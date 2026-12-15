const path = require('path');
const dotenv = require('dotenv');
const mongoose = require('mongoose');
const { Student, Staff, AttendanceLog } = require('./models');
const { getLocalDateString } = require('../utils/time');

// Load credentials from root .env file
dotenv.config({ path: path.join(__dirname, '..', '..', '.env') });

/**
 * Resolves the MongoDB connection URI from .env variables.
 * Supports either full MONGODB_URI or individual Atlas credentials.
 */
function resolveMongoUri(overrideUri) {
  if (overrideUri) return overrideUri;

  const explicitUri = (process.env.MONGODB_URI || '').trim();
  if (explicitUri) {
    return explicitUri;
  }

  const user = (process.env.MONGODB_USER || '').trim();
  const password = (process.env.MONGODB_PASSWORD || '').trim();
  const cluster = (process.env.MONGODB_CLUSTER || '').trim();
  const dbName = (process.env.MONGODB_DB_NAME || 'rfid_attendance').trim();

  if (user && password && cluster) {
    return `mongodb+srv://${encodeURIComponent(user)}:${encodeURIComponent(password)}@${cluster}/${dbName}?retryWrites=true&w=majority`;
  }

  return `mongodb://127.0.0.1:27017/${dbName}`;
}

async function connectDatabase(overrideUri) {
  const uri = resolveMongoUri(overrideUri);
  const dbName = (process.env.MONGODB_DB_NAME || 'rfid_attendance').trim();

  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  await mongoose.connect(uri, {
    dbName,
    family: 4,
    serverSelectionTimeoutMS: Number(process.env.MONGODB_TIMEOUT_MS) || 10000,
  });

  return mongoose.connection;
}

async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

async function getNextNumericId(Model) {
  const latest = await Model.findOne({}, { id: 1 }).sort({ id: -1 }).lean();
  return latest ? Number(latest.id) + 1 : 1;
}

/**
 * Ensures every student and staff member has an attendance_logs document
 * initialized to PENDING for the given date.
 */
async function ensureDailyAttendanceLogs(attendanceDate = getLocalDateString()) {
  const [students, staffMembers] = await Promise.all([
    Student.find({}, { id: 1, rfid_tag: 1 }).lean(),
    Staff.find({}, { id: 1, rfid_tag: 1 }).lean(),
  ]);

  const ops = [];

  for (const s of students) {
    ops.push({
      updateOne: {
        filter: { attendance_date: attendanceDate, role: 'STUDENT', person_id: s.id },
        update: {
          $setOnInsert: {
            attendance_date: attendanceDate,
            role: 'STUDENT',
            person_id: s.id,
            rfid_tag: s.rfid_tag,
            checkin_time: null,
            status: 'PENDING',
          },
        },
        upsert: true,
      },
    });
  }

  for (const m of staffMembers) {
    ops.push({
      updateOne: {
        filter: { attendance_date: attendanceDate, role: 'STAFF', person_id: m.id },
        update: {
          $setOnInsert: {
            attendance_date: attendanceDate,
            role: 'STAFF',
            person_id: m.id,
            rfid_tag: m.rfid_tag,
            checkin_time: null,
            status: 'PENDING',
          },
        },
        upsert: true,
      },
    });
  }

  if (ops.length > 0) {
    await AttendanceLog.bulkWrite(ops, { ordered: false });
  }
}

module.exports = {
  resolveMongoUri,
  connectDatabase,
  disconnectDatabase,
  getNextNumericId,
  ensureDailyAttendanceLogs,
};
