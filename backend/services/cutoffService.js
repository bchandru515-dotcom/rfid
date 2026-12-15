const { Setting, Student, Staff, AttendanceLog } = require('../db/models');
const { ensureDailyAttendanceLogs } = require('../db/database');
const {
  getLocalDateString,
  getLocalHHMM,
  getLocalTimestampString,
  formatTime12h,
} = require('../utils/time');
const {
  buildParentAlertMessage,
  buildStaffReminderMessage,
  dispatchAlertsBatch,
} = require('./notificationService');

let activeEvaluationPromise = null;
let autoSchedulerPausedAfterReset = false;

function setAutoSchedulerPaused(paused) {
  autoSchedulerPausedAfterReset = Boolean(paused);
}

/**
 * Evaluates student and staff attendance against the HOD's configured cut-off times.
 * Uses batched MongoDB updates and a concurrency lock so rapid clicks and the
 * background scheduler never race.
 */
async function evaluateCutoff(options = {}) {
  if (activeEvaluationPromise) {
    await activeEvaluationPromise;
  }

  const run = async () => {
    const {
      simulated = false,
      target = 'ALL',
      now = new Date(),
    } = options;

    if (simulated) {
      autoSchedulerPausedAfterReset = false;
    }

    const today = getLocalDateString(now);
    const currentHHMM = getLocalHHMM(now);
    await ensureDailyAttendanceLogs(today);

    const settings = await Setting.findOne({ id: 1 }).lean();
    const studentCutoff = settings?.student_cutoff_time || '09:00';
    const staffCutoff = settings?.staff_cutoff_time || '09:30';

    const evaluateStudents = target === 'ALL' || target === 'STUDENT';
    const evaluateStaff = target === 'ALL' || target === 'STAFF';

    const studentCutoffExceeded = evaluateStudents && (simulated || currentHHMM >= studentCutoff);
    const staffCutoffExceeded = evaluateStaff && (simulated || currentHHMM >= staffCutoff);

    let studentsMarkedAbsent = 0;
    const alertCandidates = [];

    if (studentCutoffExceeded) {
      const pendingLogs = await AttendanceLog.find(
        { attendance_date: today, role: 'STUDENT', status: 'PENDING' },
        { person_id: 1 }
      ).lean();

      const pendingIds = pendingLogs.map((l) => l.person_id);
      if (pendingIds.length > 0) {
        const updateRes = await AttendanceLog.updateMany(
          {
            attendance_date: today,
            role: 'STUDENT',
            person_id: { $in: pendingIds },
            status: 'PENDING',
          },
          { $set: { status: 'ABSENT' } }
        );
        studentsMarkedAbsent = updateRes.modifiedCount || 0;

        const pendingStudents = await Student.find({ id: { $in: pendingIds } })
          .sort({ id: 1 })
          .lean();
        const formattedCutoff = formatTime12h(studentCutoff);

        for (const student of pendingStudents) {
          alertCandidates.push({
            recipientType: 'PARENT',
            recipientName: student.student_name,
            phoneNumber: student.parent_phone,
            message: buildParentAlertMessage(student.student_name, formattedCutoff),
          });
        }
      }
    }

    if (staffCutoffExceeded) {
      const pendingStaffLogs = await AttendanceLog.find(
        { attendance_date: today, role: 'STAFF', status: 'PENDING' },
        { person_id: 1 }
      ).lean();

      const pendingIds = pendingStaffLogs.map((l) => l.person_id);
      if (pendingIds.length > 0) {
        const pendingStaff = await Staff.find({ id: { $in: pendingIds } })
          .sort({ id: 1 })
          .lean();
        const formattedCutoff = formatTime12h(staffCutoff);

        for (const member of pendingStaff) {
          alertCandidates.push({
            recipientType: 'STAFF',
            recipientName: member.staff_name,
            phoneNumber: member.staff_phone,
            message: buildStaffReminderMessage(member.assigned_class, formattedCutoff),
          });
        }
      }
    }

    const newAlerts = await dispatchAlertsBatch(today, alertCandidates);
    const parentAlertsSent = newAlerts.filter((a) => a.recipient_type === 'PARENT').length;
    const staffRemindersSent = newAlerts.filter((a) => a.recipient_type === 'STAFF').length;

    return {
      evaluatedAt: getLocalTimestampString(now),
      attendanceDate: today,
      currentHHMM,
      simulated,
      studentCutoff,
      staffCutoff,
      studentCutoffExceeded,
      staffCutoffExceeded,
      studentsMarkedAbsent,
      parentAlertsSent,
      staffRemindersSent,
      newAlerts,
    };
  };

  activeEvaluationPromise = run();
  try {
    return await activeEvaluationPromise;
  } finally {
    activeEvaluationPromise = null;
  }
}

let schedulerTimer = null;

/**
 * Starts the periodic background cut-off check.
 */
function startCutoffScheduler(intervalMs = 30000) {
  if (schedulerTimer) {
    return schedulerTimer;
  }

  evaluateCutoff({ simulated: false }).catch((err) => {
    console.error('[CutoffScheduler] Initial check error:', err.message);
  });

  schedulerTimer = setInterval(async () => {
    if (autoSchedulerPausedAfterReset) {
      return;
    }
    try {
      const result = await evaluateCutoff({ simulated: false });
      if (result.parentAlertsSent > 0 || result.staffRemindersSent > 0) {
        console.log(
          `[CutoffScheduler] ${result.evaluatedAt}: ${result.studentsMarkedAbsent} absent, ` +
            `${result.parentAlertsSent} parent SMS, ${result.staffRemindersSent} staff reminders`
        );
      }
    } catch (err) {
      console.error('[CutoffScheduler] Evaluation error:', err.message);
    }
  }, intervalMs);

  schedulerTimer.unref?.();
  return schedulerTimer;
}

function stopCutoffScheduler() {
  if (schedulerTimer) {
    clearInterval(schedulerTimer);
    schedulerTimer = null;
  }
}

module.exports = {
  evaluateCutoff,
  setAutoSchedulerPaused,
  startCutoffScheduler,
  stopCutoffScheduler,
};
