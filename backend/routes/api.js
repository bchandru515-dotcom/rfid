const express = require('express');
const mongoose = require('mongoose');
const attendanceService = require('../services/attendanceService');
const { evaluateCutoff } = require('../services/cutoffService');
const { getLocalDateString, getLocalTimeString } = require('../utils/time');

function createApiRouter() {
  const router = express.Router();

  // Hardware & server heartbeat
  router.get('/health', (req, res) => {
    const dbConnected = mongoose.connection.readyState === 1;
    res.json({
      status: dbConnected ? 'OK' : 'DEGRADED',
      service: 'RFID Attendance Backend',
      database: dbConnected ? 'MongoDB Connected' : 'MongoDB Disconnected',
      date: getLocalDateString(),
      time: getLocalTimeString(),
      hardwareEndpoint: 'POST /api/rfid/scan',
    });
  });

  // Aggregated dashboard state
  router.get('/dashboard', async (req, res, next) => {
    try {
      const snapshot = await attendanceService.getDashboardSnapshot();
      res.json(snapshot);
    } catch (err) {
      next(err);
    }
  });

  // Hardware-ready RFID scan endpoint
  router.post('/rfid/scan', async (req, res, next) => {
    try {
      const { rfid_tag, reader_id } = req.body || {};
      const scanResult = await attendanceService.processRfidScan({ rfid_tag, reader_id });
      const kpis = await attendanceService.getKpis();
      res.json({
        ...scanResult,
        kpis,
      });
    } catch (err) {
      next(err);
    }
  });

  // HOD Settings
  router.get('/settings', async (req, res, next) => {
    try {
      res.json(await attendanceService.getSettings());
    } catch (err) {
      next(err);
    }
  });

  router.put('/settings', async (req, res, next) => {
    try {
      const updated = await attendanceService.updateSettings(req.body || {});
      res.json(updated);
    } catch (err) {
      next(err);
    }
  });

  // Students CRUD
  router.get('/students', async (req, res, next) => {
    try {
      const date = req.query.date || getLocalDateString();
      res.json(await attendanceService.listStudentsWithAttendance(date));
    } catch (err) {
      next(err);
    }
  });

  router.post('/students', async (req, res, next) => {
    try {
      const created = await attendanceService.createStudent(req.body || {});
      res.status(201).json(created);
    } catch (err) {
      next(err);
    }
  });

  router.put('/students/:id', async (req, res, next) => {
    try {
      const updated = await attendanceService.updateStudent(req.params.id, req.body || {});
      res.json(updated);
    } catch (err) {
      next(err);
    }
  });

  router.put('/students', async (req, res, next) => {
    try {
      const { id, ...payload } = req.body || {};
      if (!id) {
        const err = new Error('Student id is required.');
        err.statusCode = 400;
        throw err;
      }
      const updated = await attendanceService.updateStudent(id, payload);
      res.json(updated);
    } catch (err) {
      next(err);
    }
  });

  // Staff CRUD
  router.get('/staff', async (req, res, next) => {
    try {
      const date = req.query.date || getLocalDateString();
      res.json(await attendanceService.listStaffWithAttendance(date));
    } catch (err) {
      next(err);
    }
  });

  router.post('/staff', async (req, res, next) => {
    try {
      const created = await attendanceService.createStaff(req.body || {});
      res.status(201).json(created);
    } catch (err) {
      next(err);
    }
  });

  router.put('/staff/:id', async (req, res, next) => {
    try {
      const updated = await attendanceService.updateStaff(req.params.id, req.body || {});
      res.json(updated);
    } catch (err) {
      next(err);
    }
  });

  router.put('/staff', async (req, res, next) => {
    try {
      const { id, ...payload } = req.body || {};
      if (!id) {
        const err = new Error('Staff id is required.');
        err.statusCode = 400;
        throw err;
      }
      const updated = await attendanceService.updateStaff(id, payload);
      res.json(updated);
    } catch (err) {
      next(err);
    }
  });

  // Daily reset
  router.post('/attendance/reset', async (req, res, next) => {
    try {
      const result = await attendanceService.resetDailyAttendance();
      res.json({
        ...result,
        kpis: await attendanceService.getKpis(),
      });
    } catch (err) {
      next(err);
    }
  });

  // Cut-off evaluation
  router.post('/attendance/evaluate-cutoff', async (req, res, next) => {
    try {
      const { simulated = true, target = 'ALL' } = req.body || {};
      const evaluation = await evaluateCutoff({ simulated: Boolean(simulated), target });
      res.json({
        ...evaluation,
        kpis: await attendanceService.getKpis(),
      });
    } catch (err) {
      next(err);
    }
  });

  // Alert logs
  router.get('/alerts', async (req, res, next) => {
    try {
      const date = req.query.date || null;
      res.json(await attendanceService.listAlerts(date));
    } catch (err) {
      next(err);
    }
  });

  return router;
}

module.exports = { createApiRouter };
