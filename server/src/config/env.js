require('dotenv').config();

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 5050,
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  // When MONGODB_URI is not set, the app uses a local MongoDB if one is running,
  // otherwise it starts a built-in database (development only).
  mongoUriExplicit: !!process.env.MONGODB_URI,
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/salon_spa',
  jwtSecret: process.env.JWT_SECRET || 'dev-only-secret-change-me',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '12h',
  runJobsInApi: process.env.RUN_JOBS_IN_API !== 'false',
  messagingProvider: process.env.MESSAGING_PROVIDER || 'console',
  twilio: {
    sid: process.env.TWILIO_ACCOUNT_SID,
    token: process.env.TWILIO_AUTH_TOKEN,
    smsFrom: process.env.TWILIO_SMS_FROM,
    whatsappFrom: process.env.TWILIO_WHATSAPP_FROM,
  },
  telephonySecret: process.env.TELEPHONY_WEBHOOK_SECRET || '',
};

if (env.nodeEnv === 'production' && env.jwtSecret === 'dev-only-secret-change-me') {
  throw new Error('JWT_SECRET must be set in production');
}

module.exports = env;
