import './services/logger.service.js';
import express from 'express';
import cors from 'cors';
import { config } from './config/env.js';
import { adminRoutes } from './features/admin/admin.routes.js';
import { registrationsRoutes } from './features/registrations/registrations.routes.js';
import { feedbackRoutes } from './features/feedback/feedback.routes.js';
import { errorHandler } from './middleware/errorHandler.js';

const app = express();

// Middleware
app.use(
  cors({
    origin: '*',
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);
app.use(express.json({ limit: '5mb' }));

// Health & Keep-Alive Check (Builder Center background fetching disabled post-event)
app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'AWS re:Invent Dhule API Server',
    adminKeyConfigured: Boolean(config.adminKey),
    timestamp: new Date().toISOString(),
    agent: {
      enabled: false,
      isSessionReady: false,
      lastSync: 'Disabled (post-event)',
      syncInProgress: false,
    },
  });
});

// Feature Routes
app.use('/api/admin', adminRoutes);
app.use('/api/registrations', registrationsRoutes);
app.use('/api/feedback', feedbackRoutes);

// Global Error Handler
app.use(errorHandler);

// Start Server
app.listen(config.port, () => {
  console.log(`🚀 Server running on http://localhost:${config.port}`);
  console.log(`🔒 Admin Auth: Ready (using ADMIN_KEY from .env)`);
  console.log(`ℹ️ Builder Center background fetching is disabled (post-event).`);
});
