const { Setting, Student, Staff } = require('./models');
const { ensureDailyAttendanceLogs } = require('./database');
const { getLocalDateString, getLocalTimestampString } = require('../utils/time');

const SAMPLE_STUDENTS = [
  { id: 1, rfid_tag: 'STU-1001', student_name: 'Aarav Kulkarni', parent_phone: '+91 98201 11001' },
  { id: 2, rfid_tag: 'STU-1002', student_name: 'Ananya Deshmukh', parent_phone: '+91 98201 11002' },
  { id: 3, rfid_tag: 'STU-1003', student_name: 'Rohan Nair', parent_phone: '+91 98201 11003' },
  { id: 4, rfid_tag: 'STU-1004', student_name: 'Diya Subramanian', parent_phone: '+91 98201 11004' },
  { id: 5, rfid_tag: 'STU-1005', student_name: 'Karthik Rajagopal', parent_phone: '+91 98201 11005' },
  { id: 6, rfid_tag: 'STU-1006', student_name: 'Meera Chatterjee', parent_phone: '+91 98201 11006' },
  { id: 7, rfid_tag: 'STU-1007', student_name: 'Siddharth Menon', parent_phone: '+91 98201 11007' },
  { id: 8, rfid_tag: 'STU-1008', student_name: 'Priya Venkatesh', parent_phone: '+91 98201 11008' },
  { id: 9, rfid_tag: 'STU-1009', student_name: 'Vikramaditya Joshi', parent_phone: '+91 98201 11009' },
  { id: 10, rfid_tag: 'STU-1010', student_name: 'Nandini Iyer', parent_phone: '+91 98201 11010' },
  { id: 11, rfid_tag: 'STU-1011', student_name: 'Arjun Malhotra', parent_phone: '+91 98201 11011' },
  { id: 12, rfid_tag: 'STU-1012', student_name: 'Sneha Patil', parent_phone: '+91 98201 11012' },
  { id: 13, rfid_tag: 'STU-1013', student_name: 'Pranav Gokhale', parent_phone: '+91 98201 11013' },
  { id: 14, rfid_tag: 'STU-1014', student_name: 'Kavya Krishnan', parent_phone: '+91 98201 11014' },
  { id: 15, rfid_tag: 'STU-1015', student_name: 'Aditya Bansal', parent_phone: '+91 98201 11015' },
  { id: 16, rfid_tag: 'STU-1016', student_name: 'Tanvi Saxena', parent_phone: '+91 98201 11016' },
  { id: 17, rfid_tag: 'STU-1017', student_name: 'Nikhil Rao', parent_phone: '+91 98201 11017' },
  { id: 18, rfid_tag: 'STU-1018', student_name: 'Ishita Sengupta', parent_phone: '+91 98201 11018' },
  { id: 19, rfid_tag: 'STU-1019', student_name: 'Harshvardhan Verma', parent_phone: '+91 98201 11019' },
  { id: 20, rfid_tag: 'STU-1020', student_name: 'Pooja Bhatnagar', parent_phone: '+91 98201 11020' },
  { id: 21, rfid_tag: 'STU-1021', student_name: 'Devansh Sharma', parent_phone: '+91 98201 11021' },
  { id: 22, rfid_tag: 'STU-1022', student_name: 'Rhea Dsouza', parent_phone: '+91 98201 11022' },
  { id: 23, rfid_tag: 'STU-1023', student_name: 'Yashwant Reddy', parent_phone: '+91 98201 11023' },
  { id: 24, rfid_tag: 'STU-1024', student_name: 'Shruti Hegde', parent_phone: '+91 98201 11024' },
  { id: 25, rfid_tag: 'STU-1025', student_name: 'Manish Tiwari', parent_phone: '+91 98201 11025' },
  { id: 26, rfid_tag: 'STU-1026', student_name: 'Aishwarya Pillai', parent_phone: '+91 98201 11026' },
  { id: 27, rfid_tag: 'STU-1027', student_name: 'Kunal Agarwal', parent_phone: '+91 98201 11027' },
  { id: 28, rfid_tag: 'STU-1028', student_name: 'Bhavya Nambiar', parent_phone: '+91 98201 11028' },
  { id: 29, rfid_tag: 'STU-1029', student_name: 'Tejas Suryawanshi', parent_phone: '+91 98201 11029' },
  { id: 30, rfid_tag: 'STU-1030', student_name: 'Sanya Kapoor', parent_phone: '+91 98201 11030' },
];

const SAMPLE_STAFF = [
  {
    id: 1,
    rfid_tag: 'STF-2001',
    staff_name: 'Dr. Rameshwar Prasad',
    assigned_class: 'EC701 — Embedded Systems & IoT',
    staff_phone: '+91 98110 44001',
  },
  {
    id: 2,
    rfid_tag: 'STF-2002',
    staff_name: 'Prof. Sunita Narayanan',
    assigned_class: 'EC702 — VLSI Circuit Design',
    staff_phone: '+91 98110 44002',
  },
  {
    id: 3,
    rfid_tag: 'STF-2003',
    staff_name: 'Prof. Vivek Deshpande',
    assigned_class: 'EC703 — Microcontrollers & Interfacing',
    staff_phone: '+91 98110 44003',
  },
  {
    id: 4,
    rfid_tag: 'STF-2004',
    staff_name: 'Dr. Lakshmi Sundaram',
    assigned_class: 'EC704 — Digital Signal Processing',
    staff_phone: '+91 98110 44004',
  },
  {
    id: 5,
    rfid_tag: 'STF-2005',
    staff_name: 'Prof. Arvind Krishnan',
    assigned_class: 'EC705 — Wireless Sensor Networks',
    staff_phone: '+91 98110 44005',
  },
];

/**
 * Seeds MongoDB settings, 30 sample students, and 5 sample staff on initial startup.
 * Always ensures daily PENDING attendance logs exist for today.
 */
async function seedDatabase() {
  const now = getLocalTimestampString();

  const settingsCount = await Setting.countDocuments();
  if (settingsCount === 0) {
    await Setting.create({
      id: 1,
      student_cutoff_time: '09:00',
      staff_cutoff_time: '09:30',
      updated_by: 'HOD',
      updated_at: now,
    });
  }

  const studentCount = await Student.countDocuments();
  if (studentCount === 0) {
    await Student.insertMany(
      SAMPLE_STUDENTS.map((s) => ({
        ...s,
        created_at: now,
      }))
    );
  }

  const staffCount = await Staff.countDocuments();
  if (staffCount === 0) {
    await Staff.insertMany(
      SAMPLE_STAFF.map((m) => ({
        ...m,
        created_at: now,
      }))
    );
  }

  await ensureDailyAttendanceLogs(getLocalDateString());
}

module.exports = {
  SAMPLE_STUDENTS,
  SAMPLE_STAFF,
  seedDatabase,
};
