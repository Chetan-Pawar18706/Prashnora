import cors from 'cors';
import express from 'express';
import morgan from 'morgan';
import './config/env.js';
import authRoutes from './routes/auth.js';
import quizRoutes from './routes/quizzes.js';
import attemptRoutes from './routes/attempts.js';
import adminRoutes from './routes/admin.js';
import settingsRoutes from './routes/settings.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { optionalAuth } from './middleware/auth.js';
import { createRateLimiter } from './middleware/rateLimit.js';
import { securityHeaders } from './middleware/securityHeaders.js';

export const app = express();

app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(securityHeaders);
app.use(
  cors({
    origin: process.env.CLIENT_URL || 'http://localhost:4200'
  })
);
// Larger limit because admins can upload question images as base64 data URLs.
app.use(express.json({ limit: '6mb' }));
app.use(morgan('dev'));

const authLimiter = createRateLimiter({ windowMs: 10 * 60 * 1000, max: 30 });

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);
app.use('/api/auth', authRoutes);

// Public quiz browsing works without a token, but a valid token still lets
// admins see drafts and keeps the response role-aware.
app.use('/api/quizzes', optionalAuth, quizRoutes);

app.use('/api/attempts', attemptRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/settings', settingsRoutes);

app.use(notFoundHandler);
app.use(errorHandler);
