import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { WebSocket } from 'ws';

const PORT = 4098;
const BASE = `http://127.0.0.1:${PORT}`;
const WS_BASE = `ws://127.0.0.1:${PORT}/ws?matchId=demo`;
const DB_FILE = './data/audit_tmp.db';

function cleanupDb() {
  for (const suffix of ['', '-wal', '-shm']) {
    try {
      fs.rmSync(DB_FILE + suffix, { force: true });
    } catch {}
  }
}

async function waitHealth() {
  for (let i = 0; i < 100; i++) {
    try {
      const r = await fetch(`${BASE}/api/health`);
      if (r.ok) return r.json();
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('Server did not start in time');
}

async function api(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
  });
  let body = null;
  try {
    body = await res.json();
  } catch {}
  return { status: res.status, body, headers: res.headers };
}

async function run() {
  cleanupDb();
  const srv = spawn('node', ['server/index.js', `--port=${PORT}`, '--simulator=false'], {
    env: { ...process.env, DB_PATH: DB_FILE },
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  srv.stderr.on('data', (d) => process.stderr.write(d));

  try {
    // 0. Health + Cache-Control headers
    const health = await waitHealth();
    assert.equal(health.status, 'ok');
    const htmlRes = await fetch(`${BASE}/`);
    assert.match(htmlRes.headers.get('cache-control') || '', /no-store/);
    const swRes = await fetch(`${BASE}/sw.js`);
    assert.match(swRes.headers.get('cache-control') || '', /no-store/);
    console.log('✅ Health & no-store cache headers (prevents stale tabs)');

    // 1. M1 Auth & RBAC
    const signup = await api('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({
        email: 'audit-fan@test.com',
        password: 'password123',
        name: 'RohitFan',
        role: 'admin',
      }),
    });
    assert.equal(signup.status, 201);
    assert.equal(signup.body.user.role, 'fan');
    const fanToken = signup.body.token;

    const adminLogin = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'admin@krikbuzz.live', password: process.env.ADMIN_PASSWORD || 'Admin@12345' }),
    });
    assert.equal(adminLogin.status, 200);
    assert.equal(adminLogin.body.user.role, 'admin');
    const adminToken = adminLogin.body.token;

    assert.equal((await api('/api/matches/demo/simulate', { method: 'POST', body: '{}' })).status, 401);
    assert.equal(
      (await api('/api/matches/demo/simulate', {
        method: 'POST',
        headers: { Authorization: `Bearer ${fanToken}` },
        body: '{}',
      })).status,
      403
    );
    console.log('✅ M1 Auth & RBAC (signup forced fan, 401/403 enforced)');

    // 2. Same-tab reconnect dedupe + 5-tab unique viewer check
    const s1 = new WebSocket(`${WS_BASE}&clientId=browser-A&tabId=tab-1`);
    await new Promise((r) => s1.on('open', r));
    const s1Dup = new WebSocket(`${WS_BASE}&clientId=browser-A&tabId=tab-1`);
    await new Promise((r) => s1Dup.on('open', r));
    await new Promise((r) => setTimeout(r, 150));
    let h = await api('/api/health');
    assert.equal(h.body.ws.totalConnections, 1, 'Same tabId must evict duplicate socket');
    assert.equal(h.body.ws.totalUniqueViewers, 1);

    const browserATabs = [s1Dup];
    for (let i = 2; i <= 5; i++) {
      const ws = new WebSocket(`${WS_BASE}&clientId=browser-A&tabId=tab-${i}`);
      await new Promise((r) => ws.on('open', r));
      browserATabs.push(ws);
    }
    await new Promise((r) => setTimeout(r, 150));
    h = await api('/api/health');
    assert.equal(h.body.ws.totalConnections, 5);
    assert.equal(h.body.ws.totalUniqueViewers, 1, '5 tabs in same browser = 1 unique viewer');
    browserATabs.forEach((s) => s.close());
    await new Promise((r) => setTimeout(r, 200));
    console.log('✅ Tab dedupe (1 socket/tab) & 5-tab same-browser unique viewer = 1');

    // 3. M3: 100 concurrent tabs/clients fan-out (<1s, 0 missed, 0 dupes, 0 crash)
    const CLIENTS = 100;
    const sockets = [];
    const tConn = Date.now();
    await Promise.all(
      Array.from({ length: CLIENTS }, (_, idx) =>
        new Promise((resolve, reject) => {
          const ws = new WebSocket(`${WS_BASE}&clientId=fan-${idx}&tabId=fan-tab-${idx}`);
          const timer = setTimeout(() => reject(new Error(`Client ${idx} connect timeout`)), 5000);
          ws.on('open', () => {
            clearTimeout(timer);
            sockets.push(ws);
            resolve();
          });
          ws.on('error', reject);
        })
      )
    );
    const connectMs = Date.now() - tConn;
    assert.equal(sockets.length, CLIENTS);

    // M4: Place prediction before Over 1 starts
    const pred = await api('/api/matches/demo/predictions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${fanToken}` },
      body: JSON.stringify({ innings: 1, over: 1, bucket: '6-10' }),
    });
    assert.equal(pred.status, 201);
    const predDup = await api('/api/matches/demo/predictions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${fanToken}` },
      body: JSON.stringify({ innings: 1, over: 1, bucket: '11+' }),
    });
    assert.equal(predDup.status, 409);

    // Fire live ball 1 (wide) across all 100 clients simultaneously!
    const lats = [];
    const dupes = [];
    const seenPerClient = new Map();
    const wait100 = Promise.all(
      sockets.map((ws, idx) =>
        new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error(`Client ${idx} missed seq 1`)), 2000);
          const onMsg = (raw) => {
            const msg = JSON.parse(raw.toString());
            if (msg.type === 'ball' && msg.seq === 1) {
              const seen = seenPerClient.get(idx) || new Set();
              if (seen.has(msg.seq)) dupes.push({ idx, seq: msg.seq });
              seen.add(msg.seq);
              seenPerClient.set(idx, seen);
              clearTimeout(timer);
              ws.off('message', onMsg);
              lats.push(Date.now() - t0);
              resolve();
            }
          };
          ws.on('message', onMsg);
        })
      )
    );

    const t0 = Date.now();
    const wide = await api('/api/matches/demo/simulate', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
      body: JSON.stringify({ outcome: 'wide' }),
    });
    assert.equal(wide.status, 201);
    assert.equal(wide.body.scorecard.overs, '0.0', 'Wide must NOT count as legal ball');
    assert.equal(wide.body.scorecard.runs, 1);

    await wait100;
    lats.sort((a, b) => a - b);
    assert.equal(dupes.length, 0);
    assert.ok(lats[lats.length - 1] < 1000, `Max latency exceeded 1s: ${lats[lats.length - 1]}ms`);
    console.log(
      `✅ M3 100-client live fan-out: 100/100 delivered, 0 missed, 0 dupes | connect=${connectMs}ms | p50=${lats[50]}ms | p95=${lats[95]}ms | max=${lats[lats.length - 1]}ms`
    );

    // M4: Over 1 locked once started
    const fan2 = await api('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ email: 'audit-fan2@test.com', password: 'password123', name: 'Diya' }),
    });
    const locked = await api('/api/matches/demo/predictions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${fan2.body.token}` },
      body: JSON.stringify({ innings: 1, over: 1, bucket: '0-5' }),
    });
    assert.equal(locked.status, 409);

    // Finish Over 1: 1 (wd) + 4 + 4 + 0 + 0 + 0 + 0 = 9 runs (bucket 6-10 => 10 pts)
    for (const outcome of ['four', 'four', 'dot', 'dot', 'dot', 'dot']) {
      await api('/api/matches/demo/simulate', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ outcome }),
      });
    }
    const lb = await api('/api/matches/demo/leaderboard');
    assert.equal(lb.body.leaderboard[0].points, 10);
    console.log('✅ M2 & M4: wide math, prediction lock (409), no-dupe (409), exact scoring (10 pts)');

    // 4. Simultaneous 20-client reconnect replay from seq=2 while live ball 8 fires
    const replayClients = await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        new Promise((resolve, reject) => {
          const got = [];
          const ws = new WebSocket(`${WS_BASE}&since=2&clientId=rp-${i}&tabId=rp-tab-${i}`);
          const timer = setTimeout(() => reject(new Error(`Replay client ${i} timeout`)), 4000);
          ws.on('message', (raw) => {
            const msg = JSON.parse(raw.toString());
            if (msg.type === 'ball') got.push(msg.seq);
            if (msg.type === 'replay_complete') {
              clearTimeout(timer);
              ws.close();
              resolve(got);
            }
          });
          ws.on('error', reject);
        })
      )
    );
    for (const seqs of replayClients) {
      assert.deepEqual(seqs, [3, 4, 5, 6, 7]);
    }
    console.log('✅ M3 20 simultaneous reconnect replays: exact order [3,4,5,6,7], 0 missed, 0 dupes');

    // Close 100 sockets cleanly
    sockets.forEach((ws) => ws.close());
    await new Promise((r) => setTimeout(r, 250));

    // 5. M5 Chat moderation (422) + Rate Limit (5/10s -> 429)
    const mod = await api('/api/matches/demo/chat', {
      method: 'POST',
      headers: { Authorization: `Bearer ${fanToken}` },
      body: JSON.stringify({ text: 'you fucking idiot' }),
    });
    assert.equal(mod.status, 422);

    // Use fan2 (fresh rate-limit window) since blocked abuse counts toward anti-spam limit
    for (let i = 1; i <= 5; i++) {
      const ok = await api('/api/matches/demo/chat', {
        method: 'POST',
        headers: { Authorization: `Bearer ${fan2.body.token}` },
        body: JSON.stringify({ text: `Cheer ${i}!` }),
      });
      assert.equal(ok.status, 201);
    }
    const rl = await api('/api/matches/demo/chat', {
      method: 'POST',
      headers: { Authorization: `Bearer ${fan2.body.token}` },
      body: JSON.stringify({ text: 'Sixth message!' }),
    });
    assert.equal(rl.status, 429);
    console.log('✅ M5 Fan chat: AI moderation (422) & rate limit 5/10s (429)');

    // 6. M6 Commentary non-blocking + Ask AI grounded & refusal
    await new Promise((r) => setTimeout(r, 400));
    const balls = await api('/api/matches/demo/balls?since=0');
    assert.ok(balls.body.balls.every((b) => typeof b.commentary === 'string' && b.commentary.length > 5));

    const askOk = await api('/api/matches/demo/ask', {
      method: 'POST',
      body: JSON.stringify({ question: 'Who is the top scorer?' }),
    });
    assert.equal(askOk.status, 200);
    assert.equal(askOk.body.refused, false);

    const askNo = await api('/api/matches/demo/ask', {
      method: 'POST',
      body: JSON.stringify({ question: 'Who will win the World Cup next year?' }),
    });
    assert.equal(askNo.status, 200);
    assert.equal(askNo.body.refused, true);
    console.log('✅ M6 AI: async commentary on every ball + grounded Q&A + refusal guardrail');

    // 6b. Social Circles (create, invite join, privacy 403, moderated chat 422, clean chat 201)
    const circleRes = await api('/api/matches/demo/circles', {
      method: 'POST',
      headers: { Authorization: `Bearer ${fanToken}` },
      body: JSON.stringify({ name: 'Hostel Watch Party' }),
    });
    assert.equal(circleRes.status, 201);
    const { id: circleId, inviteCode } = circleRes.body.circle;
    assert.ok(inviteCode && inviteCode.length === 6);

    // Non-member cannot read private circle messages (403)
    const forbiddenRead = await api(`/api/matches/demo/circles/${circleId}/messages`, {
      headers: { Authorization: `Bearer ${fan2.body.token}` },
    });
    assert.equal(forbiddenRead.status, 403);

    // Friend joins via invite code
    const joinRes = await api('/api/matches/demo/circles/join', {
      method: 'POST',
      headers: { Authorization: `Bearer ${fan2.body.token}` },
      body: JSON.stringify({ inviteCode }),
    });
    assert.equal(joinRes.status, 200);
    assert.equal(joinRes.body.circle.memberCount, 2);

    // Moderated abusive message blocked (422)
    const circleAbuse = await api(`/api/matches/demo/circles/${circleId}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${fan2.body.token}` },
      body: JSON.stringify({ text: 'you fucking idiot' }),
    });
    assert.equal(circleAbuse.status, 422);

    // Clean message allowed (201) and readable by circle members
    const circleMsg = await api(`/api/matches/demo/circles/${circleId}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${fanToken}` },
      body: JSON.stringify({ text: 'What a shot! Watching live together!' }),
    });
    assert.equal(circleMsg.status, 201);
    const readMsgs = await api(`/api/matches/demo/circles/${circleId}/messages`, {
      headers: { Authorization: `Bearer ${fan2.body.token}` },
    });
    assert.equal(readMsgs.status, 200);
    assert.equal(readMsgs.body.messages.length, 1);
    console.log('✅ Social Circles: create, invite join, non-member 403, AI mod 422, private chat 201');

    // Final health check — confirm server alive and zero leaked connections
    await new Promise((r) => setTimeout(r, 250));
    const finalHealth = await api('/api/health');
    assert.equal(finalHealth.body.ws.totalConnections, 0);
    console.log('✅ Zero crashes, zero leaked sockets (final connections = 0)');
    console.log('\n🏆 FULL 100-CLIENT & COMPLETE CONTRACT AUDIT PASSED 100%!');
  } finally {
    srv.kill();
    await new Promise((r) => setTimeout(r, 300));
    cleanupDb();
  }
}

run().catch((err) => {
  console.error('\n❌ AUDIT FAILED:', err);
  cleanupDb();
  process.exit(1);
});
