import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { WebSocket } from 'ws';
import { createDatabase, setDbForTesting } from '../server/db/index.js';
import { MatchPubSub } from '../server/realtime/pubsub.js';
import { MatchWebSocketHub } from '../server/realtime/wsHub.js';
import { MatchSimulator } from '../server/services/simulator.js';
import { createApp } from '../server/app.js';
import { formatOvers, getRunBucket, scorePredictionBucket } from '../server/services/cricket.js';
import { deterministicModeration } from '../server/services/moderation.js';
import { config } from '../server/config/index.js';

function startTestServer() {
  const db = createDatabase(':memory:');
  setDbForTesting(db);

  const pubsub = new MatchPubSub();
  const simulator = new MatchSimulator(pubsub);
  const server = http.createServer();
  const wsHub = new MatchWebSocketHub(server, pubsub);
  const app = createApp({ pubsub, simulator, wsHub });
  server.on('request', app);

  return new Promise((resolve) => {
    server.listen(0, () => {
      const addr = server.address();
      resolve({
        baseUrl: `http://127.0.0.1:${addr.port}`,
        wsUrl: `ws://127.0.0.1:${addr.port}`,
        db,
        pubsub,
        simulator,
        wsHub,
        app,
        close: () =>
          new Promise((done) => {
            simulator.stop();
            wsHub.close();
            server.close(() => done());
          }),
      });
    });
  });
}

async function reqJson(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
  });
  const body = await res.json();
  return { status: res.status, body };
}

test('Unit: cricket overs formatting and prediction scoring', () => {
  assert.equal(formatOvers(0), '0.0');
  assert.equal(formatOvers(5), '0.5');
  assert.equal(formatOvers(6), '1.0');
  assert.equal(formatOvers(15), '2.3');

  assert.equal(getRunBucket(0), '0-5');
  assert.equal(getRunBucket(5), '0-5');
  assert.equal(getRunBucket(6), '6-10');
  assert.equal(getRunBucket(10), '6-10');
  assert.equal(getRunBucket(11), '11+');

  assert.deepEqual(scorePredictionBucket('6-10', 8), { points: 10, actualBucket: '6-10' });
  assert.deepEqual(scorePredictionBucket('0-5', 7), { points: 3, actualBucket: '6-10' });
  assert.deepEqual(scorePredictionBucket('11+', 9), { points: 3, actualBucket: '6-10' });
  assert.deepEqual(scorePredictionBucket('0-5', 14), { points: 0, actualBucket: '11+' });
});

test('Unit: deterministic moderation catches abuse and allows friendly banter', () => {
  assert.equal(deterministicModeration('What a massive six by Kohli!').allowed, true);
  assert.equal(deterministicModeration('Bad over, need a wicket now').allowed, true);
  assert.equal(deterministicModeration('You are a fucking idiot').allowed, false);
  assert.equal(deterministicModeration('kill yourself loser').allowed, false);
  assert.equal(deterministicModeration('free crypto telegram link').allowed, false);
});

test('Integration contract: M1-M6 + WS replay + RBAC + moderation + grounding', async () => {
  const ctx = await startTestServer();
  try {
    // 1. Health check
    const health = await reqJson(`${ctx.baseUrl}/api/health`);
    assert.equal(health.status, 200);
    assert.equal(health.body.status, 'ok');

    // 2. Auth signup (client cannot escalate role to admin!)
    const signupRes = await reqJson(`${ctx.baseUrl}/api/auth/signup`, {
      method: 'POST',
      body: JSON.stringify({
        email: 'fan1@test.com',
        password: 'password123',
        name: 'Aarav',
        role: 'admin',
      }),
    });
    assert.equal(signupRes.status, 201);
    assert.ok(signupRes.body.token);
    assert.equal(signupRes.body.user.role, 'fan');
    const fanToken = signupRes.body.token;

    // Login as fan
    const loginFan = await reqJson(`${ctx.baseUrl}/api/auth/login`, {
      method: 'POST',
      body: JSON.stringify({ email: 'fan1@test.com', password: 'password123' }),
    });
    assert.equal(loginFan.status, 200);
    assert.equal(loginFan.body.user.email, 'fan1@test.com');

    // Admin login
    const loginAdmin = await reqJson(`${ctx.baseUrl}/api/auth/login`, {
      method: 'POST',
      body: JSON.stringify({
        email: config.adminEmail,
        password: config.adminPassword,
      }),
    });
    assert.equal(loginAdmin.status, 200);
    assert.equal(loginAdmin.body.user.role, 'admin');
    const adminToken = loginAdmin.body.token;

    // 3. RBAC on /simulate
    const unauthSim = await reqJson(`${ctx.baseUrl}/api/matches/demo/simulate`, {
      method: 'POST',
      body: JSON.stringify({ outcome: 'four' }),
    });
    assert.equal(unauthSim.status, 401);

    const fanSim = await reqJson(`${ctx.baseUrl}/api/matches/demo/simulate`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${fanToken}` },
      body: JSON.stringify({ outcome: 'four' }),
    });
    assert.equal(fanSim.status, 403);

    // 4. Prediction before over 1 starts -> allowed
    const pred1 = await reqJson(`${ctx.baseUrl}/api/matches/demo/predictions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${fanToken}` },
      body: JSON.stringify({ innings: 1, over: 1, bucket: '6-10' }),
    });
    assert.equal(pred1.status, 201);

    // Duplicate prediction -> 409
    const predDup = await reqJson(`${ctx.baseUrl}/api/matches/demo/predictions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${fanToken}` },
      body: JSON.stringify({ innings: 1, over: 1, bucket: '11+' }),
    });
    assert.equal(predDup.status, 409);

    // Simulate a wide (should NOT advance legal balls!) + 2 fours (= 9 runs total in over 1)
    const wideRes = await reqJson(`${ctx.baseUrl}/api/matches/demo/simulate`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ outcome: 'wide' }),
    });
    assert.equal(wideRes.status, 201);
    assert.equal(wideRes.body.scorecard.overs, '0.0');
    assert.equal(wideRes.body.scorecard.runs, 1);

    // Over 1 is now started -> new user prediction must be LOCKED (409)
    const fan2 = await reqJson(`${ctx.baseUrl}/api/auth/signup`, {
      method: 'POST',
      body: JSON.stringify({ email: 'fan2@test.com', password: 'password123', name: 'Diya' }),
    });
    const lockedPred = await reqJson(`${ctx.baseUrl}/api/matches/demo/predictions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${fan2.body.token}` },
      body: JSON.stringify({ innings: 1, over: 1, bucket: '6-10' }),
    });
    assert.equal(lockedPred.status, 409);

    // Complete over 1: two fours + four dots => total = 1 (wide) + 8 = 9 runs (bucket 6-10 => 10 pts!)
    for (const outcome of ['four', 'four', 'dot', 'dot', 'dot', 'dot']) {
      await reqJson(`${ctx.baseUrl}/api/matches/demo/simulate`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ outcome }),
      });
    }

    const lbRes = await reqJson(`${ctx.baseUrl}/api/matches/demo/leaderboard`);
    assert.equal(lbRes.status, 200);
    assert.equal(lbRes.body.leaderboard.length, 1);
    assert.equal(lbRes.body.leaderboard[0].points, 10);
    assert.equal(lbRes.body.leaderboard[0].name, 'Aarav');

    // 5. GET /balls?since=<seq>
    const ballsRes = await reqJson(`${ctx.baseUrl}/api/matches/demo/balls?since=3`);
    assert.equal(ballsRes.status, 200);
    assert.deepEqual(
      ballsRes.body.balls.map((b) => b.seq),
      [4, 5, 6, 7]
    );

    // 6. WebSocket replay with ?since=2 before live ball 8
    const wsMessages = [];
    await new Promise((resolve, reject) => {
      const ws = new WebSocket(`${ctx.wsUrl}/ws?matchId=demo&since=2`);
      const timer = setTimeout(() => reject(new Error('WS timeout')), 4000);
      ws.on('message', async (raw) => {
        const msg = JSON.parse(raw.toString());
        if (msg.type === 'ball') wsMessages.push(msg.seq);
        if (msg.type === 'replay_complete') {
          assert.deepEqual(wsMessages, [3, 4, 5, 6, 7]);
          // Trigger live ball 8
          await reqJson(`${ctx.baseUrl}/api/matches/demo/simulate`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${adminToken}` },
            body: JSON.stringify({ outcome: 'six' }),
          });
        }
        if (msg.type === 'ball' && msg.seq === 8) {
          clearTimeout(timer);
          ws.close();
          resolve();
        }
      });
      ws.on('error', reject);
    });
    assert.deepEqual(wsMessages, [3, 4, 5, 6, 7, 8]);

    // 7. Fan Chat: AI moderation (422) + Rate limit (5 msgs / 10s => 429)
    const modRes = await reqJson(`${ctx.baseUrl}/api/matches/demo/chat`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${fanToken}` },
      body: JSON.stringify({ text: 'You are a fucking idiot' }),
    });
    assert.equal(modRes.status, 422);

    ctx.app.locals.resetChatLimiter();
    for (let i = 1; i <= 5; i++) {
      const okChat = await reqJson(`${ctx.baseUrl}/api/matches/demo/chat`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${fanToken}` },
        body: JSON.stringify({ text: `Go India! Cheer ${i}` }),
      });
      assert.equal(okChat.status, 201);
    }
    const limited = await reqJson(`${ctx.baseUrl}/api/matches/demo/chat`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${fanToken}` },
      body: JSON.stringify({ text: 'Sixth message too fast!' }),
    });
    assert.equal(limited.status, 429);

    // 8. Ask the match: grounded stat + safe refusal
    const askTop = await reqJson(`${ctx.baseUrl}/api/matches/demo/ask`, {
      method: 'POST',
      body: JSON.stringify({ question: 'Who is the top scorer?' }),
    });
    assert.equal(askTop.status, 200);
    assert.equal(askTop.body.refused, false);
    assert.match(askTop.body.answer, /14|8|6/);

    const askWeather = await reqJson(`${ctx.baseUrl}/api/matches/demo/ask`, {
      method: 'POST',
      body: JSON.stringify({ question: 'What is the weather forecast tomorrow?' }),
    });
    assert.equal(askWeather.status, 200);
    assert.equal(askWeather.body.refused, true);
  } finally {
    await ctx.close();
  }
});
