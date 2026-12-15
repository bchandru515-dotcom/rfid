const mongoose = require('mongoose');

const settingSchema = new mongoose.Schema(
  {
    id: { type: Number, required: true, unique: true, default: 1 },
    student_cutoff_time: { type: String, required: true, default: '09:00' },
    staff_cutoff_time: { type: String, required: true, default: '09:30' },
    updated_by: { type: String, required: true, default: 'HOD' },
    updated_at: { type: String, required: true },
  },
  { collection: 'settings', versionKey: false }
);

const studentSchema = new mongoose.Schema(
  {
    id: { type: Number, required: true, unique: true, index: true },
    rfid_tag: { type: String, required: true, trim: true },
    student_name: { type: String, required: true, trim: true },
    parent_phone: { type: String, required: true, trim: true },
    created_at: { type: String, required: true },
  },
  { collection: 'students', versionKey: false }
);
studentSchema.index({ rfid_tag: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } });

const staffSchema = new mongoose.Schema(
  {
    id: { type: Number, required: true, unique: true, index: true },
    rfid_tag: { type: String, required: true, trim: true },
    staff_name: { type: String, required: true, trim: true },
    assigned_class: { type: String, required: true, trim: true },
    staff_phone: { type: String, required: true, trim: true },
    created_at: { type: String, required: true },
  },
  { collection: 'staff', versionKey: false }
);
staffSchema.index({ rfid_tag: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } });

const attendanceLogSchema = new mongoose.Schema(
  {
    attendance_date: { type: String, required: true, index: true },
    role: { type: String, required: true, enum: ['STUDENT', 'STAFF'] },
    person_id: { type: Number, required: true },
    rfid_tag: { type: String, required: true, trim: true },
    checkin_time: { type: String, default: null },
    status: {
      type: String,
      required: true,
      enum: ['PRESENT', 'ABSENT', 'PENDING'],
      default: 'PENDING',
    },
  },
  { collection: 'attendance_logs', versionKey: false }
);
attendanceLogSchema.index({ attendance_date: 1, role: 1, person_id: 1 }, { unique: true });
attendanceLogSchema.index({ rfid_tag: 1, attendance_date: 1 });

const alertLogSchema = new mongoose.Schema(
  {
    id: { type: Number, required: true, unique: true, index: true },
    attendance_date: { type: String, required: true, index: true },
    recipient_type: { type: String, required: true, enum: ['PARENT', 'STAFF'] },
    recipient_name: { type: String, required: true, trim: true },
    phone_number: { type: String, required: true, trim: true },
    message: { type: String, required: true },
    triggered_at: { type: String, required: true },
    status: { type: String, required: true, default: 'SENT_SIMULATED' },
  },
  { collection: 'alert_logs', versionKey: false }
);
alertLogSchema.index({ attendance_date: 1, id: -1 });

const Setting = mongoose.models.Setting || mongoose.model('Setting', settingSchema);
const Student = mongoose.models.Student || mongoose.model('Student', studentSchema);
const Staff = mongoose.models.Staff || mongoose.model('Staff', staffSchema);
const AttendanceLog = mongoose.models.AttendanceLog || mongoose.model('AttendanceLog', attendanceLogSchema);
const AlertLog = mongoose.models.AlertLog || mongoose.model('AlertLog', alertLogSchema);

module.exports = {
  Setting,
  Student,
  Staff,
  AttendanceLog,
  AlertLog,
};
