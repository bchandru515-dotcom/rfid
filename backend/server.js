const path = require('path');
const dotenv = require('dotenv');
const express = require('express');
const cors = require('cors');

dotenv.config({ path: path.join(__dirname, '..', '.env') });

const { connectDatabase, disconnectDatabase } = require('./db/database');
const { seedDatabase } = require('./db/seed');
const { createApiRouter } = require('./routes/api');
const { startCutoffScheduler, stopCutoffScheduler } = require('./services/cutoffService');

function createApp() {
  const app = express();
  app.use(cors());
  app.use(express.json());

  // REST API layer
  app.use('/api', createApiRouter());

  // Frontend layer (static glossy Gesture UI)
  const frontendDir = path.join(__dirname, '..', 'frontend');
  app.use(express.static(frontendDir));

  app.get('/', (req, res) => {
    res.sendFile(path.join(frontendDir, 'index.html'));
  });

  // Structured JSON error handler
  app.use((err, req, res, next) => {
    void next;
    const status = err.statusCode || 500;
    res.status(status).json({
      error: err.message || 'Internal Server Error',
      status,
    });
  });

  return app;
}

async function startServer() {
  const PORT = Number(process.env.PORT) || 5000;
  await connectDatabase();
  await seedDatabase();

  const app = createApp();
  const schedulerIntervalMs = Number(process.env.CUTOFF_CHECK_MS) || 30000;
  startCutoffScheduler(schedulerIntervalMs);

  const server = app.listen(PORT, () => {
    console.log(`Connected to MongoDB (${process.env.MONGODB_DB_NAME || 'rfid_attendance'})`);
    console.log(`RFID Attendance System listening at http://localhost:${PORT}`);
    console.log(`Hardware RFID Endpoint: POST http://localhost:${PORT}/api/rfid/scan`);
  });

  const shutdown = async () => {
    stopCutoffScheduler();
    server.close(async () => {
      await disconnectDatabase();
      process.exit(0);
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);

  return server;
}

if (require.main === module) {
  startServer().catch((err) => {
    console.error('[Startup Error] Failed to connect to MongoDB or start server:', err.message);
    console.error('Check your MongoDB credentials in .env (MONGODB_URI or MONGODB_USER/PASSWORD/CLUSTER).');
    process.exit(1);
  });
}

module.exports = { createApp, startServer };
