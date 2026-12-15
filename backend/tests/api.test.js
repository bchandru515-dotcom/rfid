const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const { resolveMongoUri } = require('../db/database');
const { Setting, Student, Staff, AttendanceLog, AlertLog } = require('../db/models');
const { SAMPLE_STUDENTS, SAMPLE_STAFF } = require('../db/seed');
const {
  buildParentAlertMessage,
  buildStaffReminderMessage,
} = require('../services/notificationService');
const { createApp } = require('../server');

test('.env exists and defines MongoDB credential keys', () => {
  const envPath = path.join(__dirname, '..', '..', '.env');
  assert.equal(fs.existsSync(envPath), true);
  const envText = fs.readFileSync(envPath, 'utf8');
  assert.match(envText, /^MONGODB_URI=/m);
  assert.match(envText, /^MONGODB_DB_NAME=/m);
  assert.match(envText, /^MONGODB_USER=/m);
  assert.match(envText, /^MONGODB_PASSWORD=/m);
  assert.match(envText, /^MONGODB_CLUSTER=/m);
});

test('resolveMongoUri supports explicit URI and Atlas credential fallback', () => {
  const origUri = process.env.MONGODB_URI;
  const origUser = process.env.MONGODB_USER;
  const origPass = process.env.MONGODB_PASSWORD;
  const origCluster = process.env.MONGODB_CLUSTER;
  const origDb = process.env.MONGODB_DB_NAME;

  try {
    process.env.MONGODB_URI = '';
    process.env.MONGODB_USER = 'hod_admin';
    process.env.MONGODB_PASSWORD = 'p@ss:word!';
    process.env.MONGODB_CLUSTER = 'cluster0.abcde.mongodb.net';
    process.env.MONGODB_DB_NAME = 'rfid_attendance';

    const built = resolveMongoUri();
    assert.equal(
      built,
      'mongodb+srv://hod_admin:p%40ss%3Aword!@cluster0.abcde.mongodb.net/rfid_attendance?retryWrites=true&w=majority'
    );

    process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/rfid_attendance';
    assert.equal(resolveMongoUri(), 'mongodb://127.0.0.1:27017/rfid_attendance');
  } finally {
    process.env.MONGODB_URI = origUri;
    process.env.MONGODB_USER = origUser;
    process.env.MONGODB_PASSWORD = origPass;
    process.env.MONGODB_CLUSTER = origCluster;
    process.env.MONGODB_DB_NAME = origDb;
  }
});

test('Mongoose schemas and seed datasets validate cleanly', async () => {
  assert.equal(SAMPLE_STUDENTS.length, 30);
  assert.equal(SAMPLE_STAFF.length, 5);

  const settingDoc = new Setting({
    id: 1,
    student_cutoff_time: '09:00',
    staff_cutoff_time: '09:30',
    updated_by: 'HOD',
    updated_at: '2026-12-15 09:00:00',
  });
  await settingDoc.validate();

  const studentDoc = new Student({ ...SAMPLE_STUDENTS[0], created_at: '2026-12-15 09:00:00' });
  await studentDoc.validate();

  const staffDoc = new Staff({ ...SAMPLE_STAFF[0], created_at: '2026-12-15 09:00:00' });
  await staffDoc.validate();

  const logDoc = new AttendanceLog({
    attendance_date: '2026-12-15',
    role: 'STUDENT',
    person_id: 1,
    rfid_tag: 'STU-1001',
    status: 'PENDING',
  });
  await logDoc.validate();

  const alertDoc = new AlertLog({
    id: 1,
    attendance_date: '2026-12-15',
    recipient_type: 'PARENT',
    recipient_name: 'Aarav Kulkarni',
    phone_number: '+91 98201 11001',
    message: buildParentAlertMessage('Aarav Kulkarni', '09:00 AM'),
    triggered_at: '2026-12-15 09:01:00',
  });
  await alertDoc.validate();
});

test('Alert formatting and Express app factory initialize without errors', () => {
  assert.equal(
    buildParentAlertMessage('Aarav Kulkarni', '09:00 AM'),
    'Alert: Your ward Aarav Kulkarni has not reached college by 09:00 AM.'
  );
  assert.equal(
    buildStaffReminderMessage('EC701 — Embedded Systems & IoT', '09:30 AM'),
    'Reminder: Please report to EC701 — Embedded Systems & IoT immediately. Cut-off time 09:30 AM exceeded.'
  );

  const app = createApp();
  assert.equal(typeof app.use, 'function');
});
