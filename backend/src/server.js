import mongoose from 'mongoose';
import { app } from './app.js';
import { connectDatabase } from './config/db.js';
import { User } from './models/User.js';

const port = Number(process.env.PORT) || 5000;

function assertRequiredEnvironment() {
  const required = ['MONGODB_URI', 'JWT_SECRET'];
  const missing = required.filter((key) => !process.env[key]);

  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}. Check backend/.env.`);
  }

  if (process.env.JWT_SECRET.length < 32) {
    console.warn('JWT_SECRET is shorter than 32 characters. Use a longer secret outside local development.');
  }
}

async function ensureAdminUser() {
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;
  const name = process.env.ADMIN_NAME;

  if (!email || !password || !name) {
    console.warn('Admin bootstrap skipped: ADMIN_NAME, ADMIN_EMAIL, or ADMIN_PASSWORD missing.');
    return;
  }

  const existingAdmin = await User.findOne({ email: email.toLowerCase() });
  if (existingAdmin) {
    return;
  }

  await User.create({
    name,
    email: email.toLowerCase(),
    password,
    role: 'admin'
  });

  console.log('Admin user bootstrapped');
}

async function startServer() {
  assertRequiredEnvironment();
  await connectDatabase();
  await User.init();
  await ensureAdminUser();

  const server = app.listen(port, () => {
    console.log(`Server running on http://localhost:${port}`);
  });

  const shutdown = (signal) => {
    console.log(`${signal} received. Shutting down...`);
    const forceExit = setTimeout(() => process.exit(1), 10_000);
    forceExit.unref();

    server.close(async () => {
      await mongoose.disconnect();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

startServer().catch((error) => {
  console.error('Failed to start server:', error.message);
  process.exit(1);
});
