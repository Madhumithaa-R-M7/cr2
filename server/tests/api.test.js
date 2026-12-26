import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { createTestEnvironment, TEST_ADMIN } from './helpers.js';
import { Ball } from '../src/models/Ball.js';
import { Match } from '../src/models/Match.js';
import { calculateScoreboard, formatOvers, calculateRunRate } from '../src/services/scoreboardEngine.js';
import { computePredictionPoints } from '../src/services/predictionService.js';

let envCtx;
let fanToken;
let fan2Token;
let adminToken;

before(async () => {
  envCtx = await createTestEnvironment({ autoStartSimulator: false });
});

after(async () => {
  await envCtx.cleanup();
});

describe('Health & Auth', () => {
  test('GET /api/health returns { status: "ok" }', async () => {
    const res = await request(envCtx.app).get('/api/health');
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, { status: 'ok' });
  });

  test('POST /api/auth/signup creates fan account and ignores injected role=admin', async () => {
    const res = await request(envCtx.app)
      .post('/api/auth/signup')
      .send({
        name: 'Cricket Fan',
        email: 'fan1@example.com',
        password: 'password123',
        role: 'admin', // Must be ignored!
      });
    assert.equal(res.status, 201);
    assert.ok(res.body.token);
    assert.equal(res.body.user.email, 'fan1@example.com');
    assert.equal(res.body.user.name, 'Cricket Fan');
    assert.equal(res.body.user.role, 'fan');
    assert.equal(res.body.user.passwordHash, undefined);
    fanToken = res.body.token;
  });

  test('POST /api/auth/signup rejects duplicate email', async () => {
    const res = await request(envCtx.app)
      .post('/api/auth/signup')
      .send({
        name: 'Duplicate Fan',
        email: 'fan1@example.com',
        password: 'password123',
      });
    assert.equal(res.status, 409);
  });

  test('POST /api/auth/signup creates second fan', async () => {
    const res = await request(envCtx.app)
      .post('/api/auth/signup')
      .send({
        name: 'Second Fan',
        email: 'fan2@example.com',
        password: 'password123',
      });
    assert.equal(res.status, 201);
    fan2Token = res.body.token;
  });

  test('POST /api/auth/login succeeds with valid credentials', async () => {
    const res = await request(envCtx.app)
      .post('/api/auth/login')
      .send({ email: 'fan1@example.com', password: 'password123' });
    assert.equal(res.status, 200);
    assert.ok(res.body.token);
    assert.equal(res.body.user.role, 'fan');
  });

  test('POST /api/auth/login rejects invalid password', async () => {
    const res = await request(envCtx.app)
      .post('/api/auth/login')
      .send({ email: 'fan1@example.com', password: 'wrongpassword' });
    assert.equal(res.status, 401);
  });

  test('POST /api/auth/login succeeds for seeded admin', async () => {
    const res = await request(envCtx.app)
      .post('/api/auth/login')
      .send({ email: TEST_ADMIN.email, password: TEST_ADMIN.password });
    assert.equal(res.status, 200);
    assert.equal(res.body.user.role, 'admin');
    adminToken = res.body.token;
  });

  test('RBAC: fan cannot access admin simulator or admin overview', async () => {
    const simRes = await request(envCtx.app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ action: 'start' });
    assert.equal(simRes.status, 403);

    const overviewRes = await request(envCtx.app)
      .get('/api/admin/overview')
      .set('Authorization', `Bearer ${fanToken}`);
    assert.equal(overviewRes.status, 403);
  });

  test('RBAC: admin can access simulator and overview', async () => {
    const overviewRes = await request(envCtx.app)
      .get('/api/admin/overview')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(overviewRes.status, 200);
    assert.ok(overviewRes.body.totalUsers >= 3);
    assert.ok(overviewRes.body.aiService);
  });
});

describe('Ball Simulator, Sequence Numbers & Scoreboard Engine', () => {
  test('Pure scoreboard math handles legal vs illegal deliveries correctly', () => {
    assert.equal(formatOvers(110), '18.2');
    assert.equal(calculateRunRate(156, 110), 8.51);
    assert.equal(computePredictionPoints('6-10', '6-10'), 10);
    assert.equal(computePredictionPoints('0-5', '6-10'), 3);
    assert.equal(computePredictionPoints('6-10', '11+'), 3);
    assert.equal(computePredictionPoints('0-5', '11+'), 0);
  });

  test('Illegal deliveries (wide, no-ball) increment team runs & seq, NOT legalBalls', async () => {
    // 1. Legal 4
    const b1 = await envCtx.simulator.generateNextBall('demo', {
      runs: 4, extras: 0, extraType: null, isWicket: false, isLegal: true,
    });
    // 2. Wide (+1 extra, illegal)
    const b2 = await envCtx.simulator.generateNextBall('demo', {
      runs: 0, extras: 1, extraType: 'wide', isWicket: false, isLegal: false,
    });
    // 3. No-ball with 2 runs off bat (+1 extra + 2 bat = 3, illegal)
    const b3 = await envCtx.simulator.generateNextBall('demo', {
      runs: 2, extras: 1, extraType: 'no-ball', isWicket: false, isLegal: false,
    });
    // 4. Legal wicket
    const b4 = await envCtx.simulator.generateNextBall('demo', {
      runs: 0, extras: 0, extraType: null, isWicket: true, wicketType: 'bowled', isLegal: true,
    });

    assert.deepEqual([b1.seq, b2.seq, b3.seq, b4.seq], [1, 2, 3, 4]);
    assert.equal(b2.isLegal, false);
    assert.equal(b3.isLegal, false);

    const matchRes = await request(envCtx.app).get('/api/matches/demo');
    assert.equal(matchRes.status, 200);
    assert.equal(matchRes.body.totalRuns, 8); // 4 + 1 + (2+1) + 0
    assert.equal(matchRes.body.legalBalls, 2); // Only b1 and b4
    assert.equal(matchRes.body.overs, '0.2');
    assert.equal(matchRes.body.wickets, 1);
    assert.equal(matchRes.body.extras.total, 2);
    assert.equal(matchRes.body.extras.wides, 1);
    assert.equal(matchRes.body.extras.noBalls, 1);
  });

  test('GET /api/matches/demo/balls?since=<seq> returns strictly newer balls sorted ascending', async () => {
    const res = await request(envCtx.app).get('/api/matches/demo/balls?since=2');
    assert.equal(res.status, 200);
    assert.equal(res.body.balls.length, 2);
    assert.deepEqual(
      res.body.balls.map((b) => b.seq),
      [3, 4]
    );
  });
});

describe('Predictions, Locking, Scoring & Leaderboard', () => {
  test('Rejects prediction for already-started over (over 1)', async () => {
    const res = await request(envCtx.app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: 1, over: 1, bucket: '6-10' });
    assert.equal(res.status, 409);
  });

  test('Accepts prediction for upcoming over (over 2) and rejects duplicate', async () => {
    const res1 = await request(envCtx.app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: 1, over: 2, bucket: '6-10' });
    assert.equal(res1.status, 201);
    assert.equal(res1.body.prediction.status, 'pending');

    const dup = await request(envCtx.app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ innings: 1, over: 2, bucket: '0-5' });
    assert.equal(dup.status, 409);

    // Second fan picks 0-5 (adjacent if over yields 6-10)
    const res2 = await request(envCtx.app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${fan2Token}`)
      .send({ innings: 1, over: 2, bucket: '0-5' });
    assert.equal(res2.status, 201);
  });

  test('Scores predictions accurately when Over 2 finishes and updates leaderboard', async () => {
    // Finish Over 1 (currently at 2 legal balls, need 4 more legal balls)
    for (let i = 0; i < 4; i++) {
      await envCtx.simulator.generateNextBall('demo', {
        runs: 1, extras: 0, extraType: null, isWicket: false, isLegal: true,
      });
    }

    // Now Over 2 begins! Bowl 1st ball of Over 2 (4 runs) -> verify Over 2 is now locked
    await envCtx.simulator.generateNextBall('demo', {
      runs: 4, extras: 0, extraType: null, isWicket: false, isLegal: true,
    });

    const lateRes = await request(envCtx.app)
      .post('/api/matches/demo/predictions')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ innings: 1, over: 2, bucket: '6-10' });
    assert.equal(lateRes.status, 409);

    // Complete remaining 5 balls of Over 2 (total = 4 + 4 + 0 + 0 + 0 + 0 = 8 runs -> bucket "6-10")
    await envCtx.simulator.generateNextBall('demo', {
      runs: 4, extras: 0, extraType: null, isWicket: false, isLegal: true,
    });
    for (let i = 0; i < 4; i++) {
      await envCtx.simulator.generateNextBall('demo', {
        runs: 0, extras: 0, extraType: null, isWicket: false, isLegal: true,
      });
    }

    const lbRes = await request(envCtx.app)
      .get('/api/matches/demo/leaderboard')
      .set('Authorization', `Bearer ${fanToken}`);
    assert.equal(lbRes.status, 200);
    assert.equal(lbRes.body.leaderboard.length, 2);
    // Fan 1 picked 6-10 (exact -> 10 pts); Fan 2 picked 0-5 (adjacent -> 3 pts)
    assert.equal(lbRes.body.leaderboard[0].name, 'Cricket Fan');
    assert.equal(lbRes.body.leaderboard[0].totalPoints, 10);
    assert.equal(lbRes.body.leaderboard[0].correctPredictions, 1);
    assert.equal(lbRes.body.leaderboard[1].name, 'Second Fan');
    assert.equal(lbRes.body.leaderboard[1].totalPoints, 3);
    assert.equal(lbRes.body.currentUserRank.rank, 1);
  });
});

describe('Fan Chat, Moderation & Rate Limiting', () => {
  test('Rejects unauthenticated chat', async () => {
    const res = await request(envCtx.app)
      .post('/api/matches/demo/chat')
      .send({ text: 'Hello!' });
    assert.equal(res.status, 401);
  });

  test('Rejects abusive message with HTTP 422', async () => {
    const res = await request(envCtx.app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fan2Token}`)
      .send({ text: 'What the fuck is that shot' });
    assert.equal(res.status, 422);
    assert.equal(res.body.moderated, true);
  });

  test('Allows 5 clean messages in 10 seconds and rate-limits the 6th with HTTP 429', async () => {
    for (let i = 1; i <= 5; i++) {
      const res = await request(envCtx.app)
        .post('/api/matches/demo/chat')
        .set('Authorization', `Bearer ${fanToken}`)
        .send({ text: `Go India! Cheer #${i}` });
      assert.equal(res.status, 201, `Expected message ${i} to succeed`);
    }

    const sixth = await request(envCtx.app)
      .post('/api/matches/demo/chat')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ text: 'Cheer #6 should be blocked by rate limiter' });
    assert.equal(sixth.status, 429);
  });
});

describe('Ask the Match (Grounded AI) & Bonus Summary', () => {
  test('Returns grounded verified stats matching database', async () => {
    const matchRes = await request(envCtx.app).get('/api/matches/demo');
    const score = `${matchRes.body.totalRuns}/${matchRes.body.wickets}`;

    const askScore = await request(envCtx.app)
      .post('/api/matches/demo/ask')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ question: 'How many runs has India scored?' });
    assert.equal(askScore.status, 200);
    assert.ok(askScore.body.answer.includes(score), `Expected "${askScore.body.answer}" to include "${score}"`);

    const askTop = await request(envCtx.app)
      .post('/api/matches/demo/ask')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ question: 'Who is the top scorer?' });
    assert.equal(askTop.status, 200);
    assert.ok(askTop.body.answer.includes(matchRes.body.topScorer.name));

    const askUnavailable = await request(envCtx.app)
      .post('/api/matches/demo/ask')
      .set('Authorization', `Bearer ${fanToken}`)
      .send({ question: 'What is the weather forecast tomorrow?' });
    assert.equal(askUnavailable.status, 200);
    assert.match(askUnavailable.body.answer.toLowerCase(), /cannot be determined|unavailable/);
  });

  test('GET /api/matches/demo/summary returns innings summary with highlights', async () => {
    const res = await request(envCtx.app).get('/api/matches/demo/summary?innings=1');
    assert.equal(res.status, 200);
    assert.ok(res.body.summary);
    assert.ok(res.body.highlights.length >= 1);
  });
});

describe('Admin Controls & Permanent Sequence Numbers', () => {
  test('Admin reset creates new edition without reusing or deleting ball seq numbers', async () => {
    const beforeCount = await Ball.countDocuments({ matchId: 'demo' });
    const matchBefore = await Match.findOne({ matchId: 'demo' }).lean();

    const resetRes = await request(envCtx.app)
      .post('/api/matches/demo/simulate')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ action: 'reset' });
    assert.equal(resetRes.status, 200);
    assert.equal(resetRes.body.edition, matchBefore.edition + 1);
    assert.equal(resetRes.body.lastSeq, matchBefore.lastSeq);

    const newBall = await envCtx.simulator.generateNextBall('demo', {
      runs: 6, extras: 0, extraType: null, isWicket: false, isLegal: true,
    });
    assert.equal(newBall.seq, matchBefore.lastSeq + 1);
    const afterCount = await Ball.countDocuments({ matchId: 'demo' });
    assert.equal(afterCount, beforeCount + 1);

    const newMatchView = await request(envCtx.app).get('/api/matches/demo');
    assert.equal(newMatchView.body.totalRuns, 6);
    assert.equal(newMatchView.body.legalBalls, 1);
    assert.equal(newMatchView.body.edition, matchBefore.edition + 1);
  });

  test('Scoreboard is fully recoverable from stored edition balls', async () => {
    const match = await Match.findOne({ matchId: 'demo' }).lean();
    const balls = await Ball.find({ matchId: 'demo', edition: match.edition }).sort({ seq: 1 }).lean();
    const sb = calculateScoreboard(match, balls);
    assert.equal(sb.totalRuns, 6);
    assert.equal(sb.sixes, 1);
    assert.equal(sb.overs, '0.1');
  });
});
