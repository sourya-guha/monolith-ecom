require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const connectDB = require('./config/db');
const { connectRedis, redisClient } = require('./config/redis');
const { connectKafka, produceMessage, getKafkaStatus } = require('./config/kafka');
const { verifySmtpConnection } = require('./utils/email');
const { logDependencyError } = require('./utils/dependency-logger');
const mongoose = require('mongoose');

const app = express();

const corsOptions = {
  origin: process.env.FRONTEND_URL || true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  credentials: true,
};

app.use(helmet());
app.use(cors(corsOptions));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

app.get('/api/health', (req, res) => res.json({ ok: true }));

app.get('/health', (req, res) => {
  const dependencies = {
    mongodb: mongoose.connection.readyState === 1 ? 'connected' : 'unavailable',
    redis: redisClient.isReady ? 'connected' : 'unavailable',
    kafka: getKafkaStatus(),
  };
  const databaseReady = dependencies.mongodb === 'connected';
  res.status(databaseReady ? 200 : 503).json({
    status: databaseReady && dependencies.redis === 'connected' && dependencies.kafka === 'connected'
      ? 'ok'
      : 'degraded',
    dependencies,
  });
});

app.use('/api', (req, res, next) => {
  if (mongoose.connection.readyState === 1) return next();
  console.error(JSON.stringify({
    level: 'error',
    dependency: 'mongodb',
    operation: 'request',
    method: req.method,
    path: req.originalUrl,
    readyState: mongoose.connection.readyState,
    message: 'Rejected database-backed request because MongoDB is not connected',
  }));
  return res.status(503).json({
    success: false,
    message: 'Database is temporarily unavailable. Please try again later.',
  });
});

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests, please try again later.' },
});

if (process.env.DISABLE_LIMITER !== 'true') {
  app.use(limiter);
}

app.get('/', (req, res) => {
  res.json({ message: 'Ecommerce API is running' });
});
app.use('/api/auth', require('./routes/auth.routes'));
app.use('/api/user', require('./routes/user.routes'));
app.use('/api/admin', require('./routes/admin.routes'));

app.use((req, res) => {
  res.status(404).json({ success: false, message: 'Route not found' });
});

app.use((err, req, res, next) => {
  const status = err.status || 500;
  logDependencyError('http', 'request', err, {
    method: req.method,
    path: req.originalUrl,
    status,
  });
  res.status(status).json({
    success: false,
    message: status < 500 ? err.message : 'Internal server error',
  });
});

const port = process.env.PORT || 5000;

async function startServer() {
  await connectDB();

  connectRedis().catch(() => {
    console.warn('[redis] optional dependency unavailable; cache will bypass Redis');
  });

  connectKafka(async (data) => {
    const { conversationId, senderId, text } = data;
    if (!conversationId || !senderId || !text) {
      const error = new Error('Chat event is missing conversationId, senderId, or text');
      error.code = 'INVALID_CHAT_EVENT';
      throw error;
    }

    try {
      await ChatMessage.create({
        conversation: conversationId,
        sender: senderId,
        text,
        readBy: [senderId],
      });

      await ChatConversation.findByIdAndUpdate(conversationId, {
        $set: { lastMessage: text, lastMessageAt: new Date() },
      });
    } catch (error) {
      logDependencyError('mongodb', 'persist_chat_message', error, { conversationId });
      throw error;
    }
  });

  const { startCronJobs } = require('./cron/scheduler');
  startCronJobs();
  verifySmtpConnection();

  app.listen(port, () => console.log(`Server running on port ${port}`));
}

startServer().catch((error) => {
  logDependencyError('application', 'startup', error);
  process.exitCode = 1;
});