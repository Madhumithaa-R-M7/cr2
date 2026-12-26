import dotenv from 'dotenv';

dotenv.config();

const parseOrigins = (value) => {
  if (!value) return ['http://localhost:5173', 'http://127.0.0.1:5173'];
  return value
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
};

export const env = {
  PORT: Number(process.env.PORT) || 5000,
  NODE_ENV: process.env.NODE_ENV || 'development',
  MONGODB_URI: process.env.MONGODB_URI || '',
  JWT_SECRET: process.env.JWT_SECRET || (process.env.NODE_ENV === 'production' ? '' : 'dev-only-jwt-secret-change-in-production-32chars'),
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '7d',
  GEMINI_API_KEY: process.env.GEMINI_API_KEY || '',
  GEMINI_MODEL: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite',
  CLIENT_ORIGINS: parseOrigins(process.env.CLIENT_URL),
  ADMIN_EMAIL: (process.env.ADMIN_EMAIL || '').trim().toLowerCase(),
  ADMIN_PASSWORD: process.env.ADMIN_PASSWORD || '',
  ADMIN_NAME: (process.env.ADMIN_NAME || 'Match Admin').trim(),
  SIMULATOR_INTERVAL_MS: Math.max(1000, Number(process.env.SIMULATOR_INTERVAL_MS) || 3000),
  AUTO_START_SIMULATOR: process.env.AUTO_START_SIMULATOR !== 'false',
  REDIS_URL: process.env.REDIS_URL || '',
};

export function assertProdEnv() {
  if (env.NODE_ENV === 'production') {
    const missing = [];
    if (!env.MONGODB_URI) missing.push('MONGODB_URI');
    if (!env.JWT_SECRET || env.JWT_SECRET.length < 16) missing.push('JWT_SECRET (min 16 chars)');
    if (missing.length > 0) {
      throw new Error(`Missing required production environment variables: ${missing.join(', ')}`);
    }
  }
}
