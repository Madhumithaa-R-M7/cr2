import bcrypt from 'bcryptjs';
import { User } from '../models/User.js';
import { Match } from '../models/Match.js';
import { DEMO_MATCH_CONFIG } from '../simulator/teamsData.js';
import { env } from '../config/env.js';

export async function seedDemoMatch() {
  const existing = await Match.findOne({ matchId: DEMO_MATCH_CONFIG.matchId });
  if (existing) {
    return existing;
  }

  return Match.create({
    matchId: DEMO_MATCH_CONFIG.matchId,
    title: DEMO_MATCH_CONFIG.title,
    venue: DEMO_MATCH_CONFIG.venue,
    format: DEMO_MATCH_CONFIG.format,
    oversLimit: DEMO_MATCH_CONFIG.oversLimit,
    teamA: DEMO_MATCH_CONFIG.teamA,
    teamACode: DEMO_MATCH_CONFIG.teamACode,
    teamAFlag: DEMO_MATCH_CONFIG.teamAFlag,
    teamB: DEMO_MATCH_CONFIG.teamB,
    teamBCode: DEMO_MATCH_CONFIG.teamBCode,
    teamBFlag: DEMO_MATCH_CONFIG.teamBFlag,
    status: 'live',
    currentInnings: 1,
    totalRuns: 0,
    wickets: 0,
    legalBalls: 0,
    target: null,
    currentOver: 0,
    lastSeq: 0,
    edition: 1,
    battingOrderA: DEMO_MATCH_CONFIG.battingOrderA,
    battingOrderB: DEMO_MATCH_CONFIG.battingOrderB,
    bowlersA: DEMO_MATCH_CONFIG.bowlersA,
    bowlersB: DEMO_MATCH_CONFIG.bowlersB,
  });
}

export async function seedAdminUser() {
  if (!env.ADMIN_EMAIL || !env.ADMIN_PASSWORD) {
    return null;
  }

  const existing = await User.findOne({ email: env.ADMIN_EMAIL });
  if (existing) {
    if (existing.role !== 'admin') {
      existing.role = 'admin';
      await existing.save();
    }
    return existing;
  }

  const passwordHash = await bcrypt.hash(env.ADMIN_PASSWORD, 10);
  const admin = await User.create({
    name: env.ADMIN_NAME || 'Match Admin',
    email: env.ADMIN_EMAIL,
    passwordHash,
    role: 'admin',
  });
  console.log(`[Seed] Created initial admin account: ${admin.email}`);
  return admin;
}

export async function seedAll() {
  const match = await seedDemoMatch();
  const admin = await seedAdminUser();
  return { match, admin };
}

// Allow running standalone via `npm run seed`
const isDirectRun =
  process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('/src/utils/seed.js');

if (isDirectRun) {
  const { connectDB, disconnectDB } = await import('../config/db.js');
  connectDB(env.MONGODB_URI)
    .then(() => seedAll())
    .then(() => {
      console.log('[Seed] Done.');
      return disconnectDB();
    })
    .catch((err) => {
      console.error('[Seed] Failed:', err);
      process.exit(1);
    });
}
