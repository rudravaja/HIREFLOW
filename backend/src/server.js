import app from './app.js';
import { env } from './config/env.js';
import { connectDB } from './config/db.js';
import { startAutomationScheduler } from './jobs/automationJob.js';
import { startNotificationCleanupScheduler } from './jobs/notificationCleanupJob.js';

const startServer = async () => {
  try {
    await connectDB();
    startAutomationScheduler();
    startNotificationCleanupScheduler();

    app.listen(env.port, () => {
      console.log(`HireFlow backend running on http://localhost:${env.port} (${env.nodeEnv})`);
    });
  } catch (err) {
    console.error('Failed to start HireFlow backend:', err);
    process.exit(1);
  }
};

startServer();
