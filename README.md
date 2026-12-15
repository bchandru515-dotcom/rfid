# Smart RFID-Based Student & Staff Attendance Management System

A three-layer full-stack engineering prototype built with **HTML/CSS/JavaScript** (Frontend), **Node.js + Express** (Backend), and **MongoDB via Mongoose** (Database) with credentials stored in `.env`.

## Architecture

1. **Database Layer (`backend/db/`)**
   - `models.js`: Mongoose schemas (`settings`, `students`, `staff`, `attendance_logs`, `alert_logs`).
   - `database.js`: Loads credentials from `.env` (`MONGODB_URI` or `MONGODB_USER` + `MONGODB_PASSWORD` + `MONGODB_CLUSTER` + `MONGODB_DB_NAME`) and connects via Mongoose.
   - `seed.js`: Auto-seeds 30 student records (`STU-1001`–`STU-1030`), 5 teaching staff records (`STF-2001`–`STF-2005`), default HOD cut-off times (`09:00` / `09:30`), and daily `PENDING` logs on first startup.

2. **Backend Layer (`backend/`)**
   - `server.js`: Express server serving `/api/*` and static frontend assets, plus background cut-off scheduler (`30s` interval).
   - `routes/api.js`: REST endpoints for RFID scans, HOD settings, student/staff CRUD, cut-off evaluation, daily reset, and alert logs.
   - `services/attendanceService.js`: Attendance state, KPI aggregation, and RFID lookup.
   - `services/cutoffService.js`: Cut-off deadline comparison & background scheduler.
   - `services/notificationService.js`: Pluggable SMS alert dispatcher (`SENT_SIMULATED` default, ready for Fast2SMS / Twilio).

3. **Frontend Layer (`frontend/`)**
   - `index.html`, `styles.css`, `app.js`: Light glossy Gesture UI HOD console featuring draggable virtual RFID card + MFRC522 reader pad, swipeable table rows (swipe right to scan, swipe left to inline edit), swipe-to-dismiss toasts, dynamic cut-off controls, and live alert feed.

## Configuration (`.env`)

Edit `.env` in the project root with your MongoDB credentials:

```env
PORT=5000
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/rfid_attendance?retryWrites=true&w=majority
MONGODB_DB_NAME=rfid_attendance
```

Or leave `MONGODB_URI=` blank and fill `MONGODB_USER`, `MONGODB_PASSWORD`, and `MONGODB_CLUSTER`.

## Quick Start

```bash
npm start
```

Open `http://localhost:5000` in your browser.

## Run Tests

```bash
npm test
```

## Hardware API Reference

Send an HTTP `POST` request from an ESP32 / NodeMCU / Pico W when an MFRC522 card is scanned:

```http
POST /api/rfid/scan
Content-Type: application/json

{
  "rfid_tag": "STU-1001",
  "reader_id": "MAIN_GATE_MFRC522"
}
```
