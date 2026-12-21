import { WebSocket } from 'ws';

/**
 * 50-client realtime fan-out & reconnect-replay verification script.
 * Usage: node scripts/loadtest.js [http://localhost:4000] [adminEmail] [adminPassword]
 */
const BASE_URL = process.argv[2] || 'http://localhost:4000';
const ADMIN_EMAIL = process.argv[3] || process.env.ADMIN_EMAIL || 'admin@krikbuzz.live';
const ADMIN_PASSWORD = process.argv[4] || process.env.ADMIN_PASSWORD || 'Admin@12345';
const WS_BASE = BASE_URL.replace(/^http/, 'ws');
const CLIENT_COUNT = 50;

async function jsonReq(path, options = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`${path} failed (${res.status}): ${JSON.stringify(data)}`);
  return data;
}

async function run() {
  console.log(`\n🚀 Krikbuzz Live Load & Replay Test against ${BASE_URL}`);

  const login = await jsonReq('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
  });
  const adminToken = login.token;

  const before = await jsonReq('/api/matches/demo');
  const startSeq = before.match.lastSeq;
  console.log(`   Starting seq: ${startSeq}. Connecting ${CLIENT_COUNT} concurrent WebSocket clients...`);

  const clients = [];
  const latencies = new Map();

  await Promise.all(
    Array.from({ length: CLIENT_COUNT }, (_, idx) => {
      return new Promise((resolve, reject) => {
        const ws = new WebSocket(`${WS_BASE}/ws?matchId=demo`);
        const timeout = setTimeout(() => reject(new Error(`Client ${idx} open timeout`)), 5000);
        ws.on('open', () => {
          clearTimeout(timeout);
          resolve();
        });
        ws.on('error', reject);
        clients.push(ws);
      });
    })
  );

  console.log(`   ✓ All ${CLIENT_COUNT} clients connected.`);

  let t0 = 0;
  let targetSeq = startSeq + 1;

  const receivePromises = clients.map((ws, idx) => {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(
        () => reject(new Error(`Client ${idx} missed seq ${targetSeq}`)),
        2500
      );
      ws.on('message', (raw) => {
        const msg = JSON.parse(raw.toString());
        if (msg.type === 'ball' && msg.seq >= targetSeq) {
          clearTimeout(timeout);
          latencies.set(idx, Date.now() - t0);
          resolve();
        }
      });
    });
  });

  t0 = Date.now();
  const sim = await jsonReq('/api/matches/demo/simulate', {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ outcome: 'six' }),
  });
  targetSeq = sim.ball.seq;

  await Promise.all(receivePromises);
  const values = [...latencies.values()].sort((a, b) => a - b);
  const p50 = values[Math.floor(values.length * 0.5)];
  const p95 = values[Math.floor(values.length * 0.95)];
  const max = values[values.length - 1];

  console.log(
    `   ✓ Fan-out complete for seq ${targetSeq}: ${values.length}/${CLIENT_COUNT} clients | p50=${p50}ms | p95=${p95}ms | max=${max}ms`
  );
  if (max > 1000) {
    throw new Error(`Latency SLA exceeded! max=${max}ms > 1000ms`);
  }

  clients.forEach((ws) => ws.close());

  // Reconnect replay test
  const replayFrom = Math.max(0, targetSeq - 3);
  await jsonReq('/api/matches/demo/simulate', {
    method: 'POST',
    headers: { Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ count: 2 }),
  });
  const after = await jsonReq('/api/matches/demo');
  const expectedCount = after.match.lastSeq - replayFrom;

  const replayed = [];
  await new Promise((resolve, reject) => {
    const ws = new WebSocket(`${WS_BASE}/ws?matchId=demo&since=${replayFrom}`);
    const timeout = setTimeout(() => reject(new Error('Replay timeout')), 4000);
    ws.on('message', (raw) => {
      const msg = JSON.parse(raw.toString());
      if (msg.type === 'ball') replayed.push(msg.seq);
      if (msg.type === 'replay_complete') {
        clearTimeout(timeout);
        ws.close();
        resolve();
      }
    });
    ws.on('error', reject);
  });

  const strictlyOrdered = replayed.every((s, i) => i === 0 || s === replayed[i - 1] + 1);
  console.log(
    `   ✓ Reconnect replay from seq=${replayFrom}: received ${replayed.length}/${expectedCount} balls, strictly ordered=${strictlyOrdered}`
  );

  if (replayed.length !== expectedCount || !strictlyOrdered) {
    throw new Error(`Replay mismatch! got ${JSON.stringify(replayed)}`);
  }

  console.log('\n🎉 PASS: 50-client fan-out under 1s and exact reconnect replay verified!\n');
}

run().catch((err) => {
  console.error('\n❌ LOAD TEST FAILED:', err.message);
  process.exit(1);
});
