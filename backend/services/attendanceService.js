const { Setting, Student, Staff, AttendanceLog, AlertLog } = require('../db/models');
const { ensureDailyAttendanceLogs, getNextNumericId } = require('../db/database');
const { setAutoSchedulerPaused } = require('./cutoffService');
const {
  getLocalDateString,
  getLocalTimeString,
  getLocalTimestampString,
  formatTime12h,
  isValidHHMM,
} = require('../utils/time');

function normalizeTag(tag) {
  return String(tag || '').trim();
}

async function getSettings() {
  return Setting.findOne({ id: 1 }).lean();
}

async function updateSettings({ student_cutoff_time, staff_cutoff_time, updated_by = 'HOD' }) {
  const current = await getSettings();
  const nextStudentCutoff = student_cutoff_time !== undefined
    ? String(student_cutoff_time).trim()
    : current.student_cutoff_time;
  const nextStaffCutoff = staff_cutoff_time !== undefined
    ? String(staff_cutoff_time).trim()
    : current.staff_cutoff_time;

  if (!isValidHHMM(nextStudentCutoff)) {
    const err = new Error('Invalid student_cutoff_time. Expected HH:MM (24-hour).');
    err.statusCode = 400;
    throw err;
  }
  if (!isValidHHMM(nextStaffCutoff)) {
    const err = new Error('Invalid staff_cutoff_time. Expected HH:MM (24-hour).');
    err.statusCode = 400;
    throw err;
  }

  const now = getLocalTimestampString();
  await Setting.updateOne(
    { id: 1 },
    {
      $set: {
        student_cutoff_time: nextStudentCutoff,
        staff_cutoff_time: nextStaffCutoff,
        updated_by: String(updated_by || 'HOD').trim(),
        updated_at: now,
      },
    }
  );

  setAutoSchedulerPaused(false);
  return getSettings();
}

async function listStudentsWithAttendance(attendanceDate = getLocalDateString()) {
  await ensureDailyAttendanceLogs(attendanceDate);

  const [students, logs, parentAlerts] = await Promise.all([
    Student.find({}).sort({ id: 1 }).lean(),
    AttendanceLog.find({ attendance_date: attendanceDate, role: 'STUDENT' }).lean(),
    AlertLog.find({ attendance_date: attendanceDate, recipient_type: 'PARENT' })
      .sort({ id: -1 })
      .lean(),
  ]);

  const logByPerson = new Map(logs.map((l) => [l.person_id, l]));
  const alertByKey = new Map();
  for (const al of parentAlerts) {
    const key = `${al.recipient_name}::${al.phone_number}`;
    if (!alertByKey.has(key)) {
      alertByKey.set(key, al);
    }
  }

  return students.map((s) => {
    const log = logByPerson.get(s.id);
    const alert = alertByKey.get(`${s.student_name}::${s.parent_phone}`);
    return {
      ...s,
      attendance_date: attendanceDate,
      checkin_time: log?.checkin_time || null,
      status: log?.status || 'PENDING',
      alert_status: alert?.status || null,
      alert_triggered_at: alert?.triggered_at || null,
    };
  });
}

async function listStaffWithAttendance(attendanceDate = getLocalDateString()) {
  await ensureDailyAttendanceLogs(attendanceDate);

  const [staffMembers, logs, staffAlerts] = await Promise.all([
    Staff.find({}).sort({ id: 1 }).lean(),
    AttendanceLog.find({ attendance_date: attendanceDate, role: 'STAFF' }).lean(),
    AlertLog.find({ attendance_date: attendanceDate, recipient_type: 'STAFF' })
      .sort({ id: -1 })
      .lean(),
  ]);

  const logByPerson = new Map(logs.map((l) => [l.person_id, l]));
  const alertByKey = new Map();
  for (const al of staffAlerts) {
    const key = `${al.recipient_name}::${al.phone_number}`;
    if (!alertByKey.has(key)) {
      alertByKey.set(key, al);
    }
  }

  return staffMembers.map((m) => {
    const log = logByPerson.get(m.id);
    const alert = alertByKey.get(`${m.staff_name}::${m.staff_phone}`);
    return {
      ...m,
      attendance_date: attendanceDate,
      checkin_time: log?.checkin_time || null,
      status: log?.status || 'PENDING',
      reminder_status: alert?.status || null,
      reminder_triggered_at: alert?.triggered_at || null,
    };
  });
}

async function listAlerts(attendanceDate = null) {
  if (attendanceDate) {
    return AlertLog.find({ attendance_date: attendanceDate }).sort({ id: -1 }).lean();
  }
  return AlertLog.find({}).sort({ id: -1 }).limit(200).lean();
}

async function assertUniqueRfidTag(rfidTag, exclude = null) {
  const normalized = normalizeTag(rfidTag);
  if (!normalized) {
    const err = new Error('rfid_tag is required.');
    err.statusCode = 400;
    throw err;
  }

  const studentMatch = await Student.findOne({ rfid_tag: normalized })
    .collation({ locale: 'en', strength: 2 })
    .lean();

  if (studentMatch && !(exclude?.role === 'STUDENT' && exclude?.id === studentMatch.id)) {
    const err = new Error(`RFID tag "${normalized}" is already assigned to Student #${studentMatch.id}.`);
    err.statusCode = 409;
    throw err;
  }

  const staffMatch = await Staff.findOne({ rfid_tag: normalized })
    .collation({ locale: 'en', strength: 2 })
    .lean();

  if (staffMatch && !(exclude?.role === 'STAFF' && exclude?.id === staffMatch.id)) {
    const err = new Error(`RFID tag "${normalized}" is already assigned to Staff #${staffMatch.id}.`);
    err.statusCode = 409;
    throw err;
  }
}

async function createStudent({ rfid_tag, student_name, parent_phone }) {
  const tag = normalizeTag(rfid_tag);
  const name = String(student_name || '').trim();
  const phone = String(parent_phone || '').trim();

  if (!tag || !name || !phone) {
    const err = new Error('rfid_tag, student_name, and parent_phone are required.');
    err.statusCode = 400;
    throw err;
  }

  await assertUniqueRfidTag(tag);

  const id = await getNextNumericId(Student);
  const now = getLocalTimestampString();
  const created = await Student.create({
    id,
    rfid_tag: tag,
    student_name: name,
    parent_phone: phone,
    created_at: now,
  });

  await ensureDailyAttendanceLogs(getLocalDateString());
  return created.toObject();
}

async function updateStudent(id, { rfid_tag, student_name, parent_phone }) {
  const studentId = Number(id);
  const existing = await Student.findOne({ id: studentId }).lean();
  if (!existing) {
    const err = new Error(`Student #${id} not found.`);
    err.statusCode = 404;
    throw err;
  }

  const tag = rfid_tag !== undefined ? normalizeTag(rfid_tag) : existing.rfid_tag;
  const name = student_name !== undefined ? String(student_name).trim() : existing.student_name;
  const phone = parent_phone !== undefined ? String(parent_phone).trim() : existing.parent_phone;

  if (!tag || !name || !phone) {
    const err = new Error('rfid_tag, student_name, and parent_phone cannot be empty.');
    err.statusCode = 400;
    throw err;
  }

  await assertUniqueRfidTag(tag, { role: 'STUDENT', id: studentId });

  await Student.updateOne(
    { id: studentId },
    { $set: { rfid_tag: tag, student_name: name, parent_phone: phone } }
  );

  const today = getLocalDateString();
  await AttendanceLog.updateOne(
    { attendance_date: today, role: 'STUDENT', person_id: studentId },
    { $set: { rfid_tag: tag } }
  );

  return Student.findOne({ id: studentId }).lean();
}

async function createStaff({ rfid_tag, staff_name, assigned_class, staff_phone }) {
  const tag = normalizeTag(rfid_tag);
  const name = String(staff_name || '').trim();
  const assignedClass = String(assigned_class || '').trim();
  const phone = String(staff_phone || '').trim();

  if (!tag || !name || !assignedClass || !phone) {
    const err = new Error('rfid_tag, staff_name, assigned_class, and staff_phone are required.');
    err.statusCode = 400;
    throw err;
  }

  await assertUniqueRfidTag(tag);

  const id = await getNextNumericId(Staff);
  const now = getLocalTimestampString();
  const created = await Staff.create({
    id,
    rfid_tag: tag,
    staff_name: name,
    assigned_class: assignedClass,
    staff_phone: phone,
    created_at: now,
  });

  await ensureDailyAttendanceLogs(getLocalDateString());
  return created.toObject();
}

async function updateStaff(id, { rfid_tag, staff_name, assigned_class, staff_phone }) {
  const staffId = Number(id);
  const existing = await Staff.findOne({ id: staffId }).lean();
  if (!existing) {
    const err = new Error(`Staff #${id} not found.`);
    err.statusCode = 404;
    throw err;
  }

  const tag = rfid_tag !== undefined ? normalizeTag(rfid_tag) : existing.rfid_tag;
  const name = staff_name !== undefined ? String(staff_name).trim() : existing.staff_name;
  const assignedClass = assigned_class !== undefined
    ? String(assigned_class).trim()
    : existing.assigned_class;
  const phone = staff_phone !== undefined ? String(staff_phone).trim() : existing.staff_phone;

  if (!tag || !name || !assignedClass || !phone) {
    const err = new Error('rfid_tag, staff_name, assigned_class, and staff_phone cannot be empty.');
    err.statusCode = 400;
    throw err;
  }

  await assertUniqueRfidTag(tag, { role: 'STAFF', id: staffId });

  await Staff.updateOne(
    { id: staffId },
    {
      $set: {
        rfid_tag: tag,
        staff_name: name,
        assigned_class: assignedClass,
        staff_phone: phone,
      },
    }
  );

  const today = getLocalDateString();
  await AttendanceLog.updateOne(
    { attendance_date: today, role: 'STAFF', person_id: staffId },
    { $set: { rfid_tag: tag } }
  );

  return Staff.findOne({ id: staffId }).lean();
}

/**
 * Processes an incoming RFID card scan from either the UI simulator or physical ESP32/NodeMCU/Pico reader.
 */
async function processRfidScan({ rfid_tag, reader_id = 'GATE-SIMULATOR' }) {
  const tag = normalizeTag(rfid_tag);
  if (!tag) {
    const err = new Error('rfid_tag is required in JSON payload.');
    err.statusCode = 400;
    throw err;
  }

  const today = getLocalDateString();
  const checkinTime = getLocalTimeString();
  await ensureDailyAttendanceLogs(today);

  const student = await Student.findOne({ rfid_tag: tag })
    .collation({ locale: 'en', strength: 2 })
    .lean();

  if (student) {
    const currentLog = await AttendanceLog.findOne({
      attendance_date: today,
      role: 'STUDENT',
      person_id: student.id,
    }).lean();

    const alreadyCheckedIn = currentLog?.status === 'PRESENT' && Boolean(currentLog?.checkin_time);
    const effectiveTime = alreadyCheckedIn ? currentLog.checkin_time : checkinTime;

    await AttendanceLog.updateOne(
      { attendance_date: today, role: 'STUDENT', person_id: student.id },
      {
        $set: {
          status: 'PRESENT',
          checkin_time: effectiveTime,
          rfid_tag: student.rfid_tag,
        },
      }
    );

    return {
      recognized: true,
      role: 'STUDENT',
      reader_id,
      alreadyCheckedIn,
      attendanceDate: today,
      checkinTime: effectiveTime,
      checkinTime12h: formatTime12h(effectiveTime),
      person: {
        id: student.id,
        rfid_tag: student.rfid_tag,
        name: student.student_name,
        phone: student.parent_phone,
      },
      message: alreadyCheckedIn
        ? `${student.student_name} already checked in at ${formatTime12h(effectiveTime)}.`
        : `${student.student_name} checked in at ${formatTime12h(effectiveTime)}.`,
    };
  }

  const staffMember = await Staff.findOne({ rfid_tag: tag })
    .collation({ locale: 'en', strength: 2 })
    .lean();

  if (staffMember) {
    const currentLog = await AttendanceLog.findOne({
      attendance_date: today,
      role: 'STAFF',
      person_id: staffMember.id,
    }).lean();

    const alreadyCheckedIn = currentLog?.status === 'PRESENT' && Boolean(currentLog?.checkin_time);
    const effectiveTime = alreadyCheckedIn ? currentLog.checkin_time : checkinTime;

    await AttendanceLog.updateOne(
      { attendance_date: today, role: 'STAFF', person_id: staffMember.id },
      {
        $set: {
          status: 'PRESENT',
          checkin_time: effectiveTime,
          rfid_tag: staffMember.rfid_tag,
        },
      }
    );

    return {
      recognized: true,
      role: 'STAFF',
      reader_id,
      alreadyCheckedIn,
      attendanceDate: today,
      checkinTime: effectiveTime,
      checkinTime12h: formatTime12h(effectiveTime),
      person: {
        id: staffMember.id,
        rfid_tag: staffMember.rfid_tag,
        name: staffMember.staff_name,
        assigned_class: staffMember.assigned_class,
        phone: staffMember.staff_phone,
      },
      message: alreadyCheckedIn
        ? `${staffMember.staff_name} already reported at ${formatTime12h(effectiveTime)}.`
        : `${staffMember.staff_name} checked in for ${staffMember.assigned_class} at ${formatTime12h(effectiveTime)}.`,
    };
  }

  const err = new Error(`Unregistered RFID tag "${tag}". Assign it to a student or staff record first.`);
  err.statusCode = 404;
  throw err;
}

async function resetDailyAttendance(attendanceDate = getLocalDateString()) {
  setAutoSchedulerPaused(true);
  await ensureDailyAttendanceLogs(attendanceDate);

  await Promise.all([
    AttendanceLog.updateMany(
      { attendance_date: attendanceDate },
      { $set: { status: 'PENDING', checkin_time: null } }
    ),
    AlertLog.deleteMany({ attendance_date: attendanceDate }),
  ]);

  return {
    reset: true,
    attendanceDate,
    resetAt: getLocalTimestampString(),
  };
}

async function getKpis(attendanceDate = getLocalDateString()) {
  const [students, staff, alerts] = await Promise.all([
    listStudentsWithAttendance(attendanceDate),
    listStaffWithAttendance(attendanceDate),
    listAlerts(attendanceDate),
  ]);

  const totalStudents = students.length;
  const presentStudents = students.filter((s) => s.status === 'PRESENT').length;
  const absentStudents = students.filter((s) => s.status === 'ABSENT').length;
  const pendingStudents = students.filter((s) => s.status === 'PENDING').length;

  const totalStaff = staff.length;
  const presentStaff = staff.filter((m) => m.status === 'PRESENT').length;
  const pendingStaff = staff.filter((m) => m.status !== 'PRESENT').length;

  const parentAlertsSent = alerts.filter((a) => a.recipient_type === 'PARENT').length;
  const staffRemindersSent = alerts.filter((a) => a.recipient_type === 'STAFF').length;

  return {
    totalStudents,
    presentStudents,
    absentStudents,
    pendingStudents,
    totalStaff,
    presentStaff,
    pendingStaff,
    parentAlertsSent,
    staffRemindersSent,
  };
}

async function getDashboardSnapshot() {
  const today = getLocalDateString();
  const [settings, students, staff, alerts, kpis] = await Promise.all([
    getSettings(),
    listStudentsWithAttendance(today),
    listStaffWithAttendance(today),
    listAlerts(today),
    getKpis(today),
  ]);

  return {
    attendanceDate: today,
    serverTime: getLocalTimeString(),
    serverTime12h: formatTime12h(getLocalTimeString()),
    settings,
    kpis,
    students,
    staff,
    alerts,
  };
}

module.exports = {
  getSettings,
  updateSettings,
  listStudentsWithAttendance,
  listStaffWithAttendance,
  listAlerts,
  createStudent,
  updateStudent,
  createStaff,
  updateStaff,
  processRfidScan,
  resetDailyAttendance,
  getKpis,
  getDashboardSnapshot,
};
