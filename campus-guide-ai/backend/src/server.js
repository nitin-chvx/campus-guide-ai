import express from 'express';
import process from 'node:process';
import cors from 'cors';
import dotenv from 'dotenv';
import { testDatabaseConnection } from './db.js';
import buildingsRouter from './routes/buildings.js';
import chatRouter from './routes/chat.js';
import notificationsRouter from './routes/notifications.js';
import infrastructureRouter from './routes/infrastructure.js';
import { getTrustProxyHops, proxyDiagnostic } from './middleware/proxyConfig.js';

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT || 5000);
const localDevelopmentOrigins = new Set([
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:4173',
  'http://127.0.0.1:4173',
]);
const configuredFrontendOrigin = process.env.FRONTEND_URL || 'http://localhost:5173';
const isProduction = process.env.NODE_ENV === 'production' ||
  Boolean(process.env.FRONTEND_URL && !localDevelopmentOrigins.has(process.env.FRONTEND_URL));
const allowedFrontendOrigins = new Set([configuredFrontendOrigin]);

if (!isProduction) {
  for (const origin of localDevelopmentOrigins) {
    allowedFrontendOrigins.add(origin);
  }
}

// Render forwards the original client address in X-Forwarded-For.
app.set('trust proxy', getTrustProxyHops());

app.use(
  cors({
    origin(origin, callback) {
      callback(null, Boolean(origin && allowedFrontendOrigins.has(origin)));
    },
  })
);

app.use(express.json({ limit: '1mb' }));

app.get('/api/health', async (_req, res) => {
  try {
    const db = await testDatabaseConnection();

    res.json({
      success: true,
      service: 'campus-guide-ai-backend',
      database: 'connected',
      time: db.now,
      ai: {
        geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
        grokConfigured: Boolean(process.env.XAI_API_KEY),
      },
    });
  } catch (error) {
    console.error('Health check database error:', error);

    res.status(503).json({
      success: false,
      service: 'campus-guide-ai-backend',
      database: 'disconnected',
      message: 'Backend is running, but the database is not connected.',
    });
  }
});

app.use('/api/buildings', buildingsRouter);
app.use('/api/chat', proxyDiagnostic, chatRouter);
app.use('/api/notifications', notificationsRouter);
app.use('/api', infrastructureRouter);

app.use((_req, res) => {
  res.status(404).json({
    success: false,
    message: 'API route not found.',
  });
});

app.listen(PORT, () => {
  console.log(`Campus Guide-AI backend running on http://localhost:${PORT}`);
});
