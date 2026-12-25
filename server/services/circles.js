import crypto from 'node:crypto';

export const MAX_CIRCLE_MEMBERS = 12;

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateInviteCode(len = 6) {
  let code = '';
  for (let i = 0; i < len; i++) {
    code += CODE_CHARS[crypto.randomInt(0, CODE_CHARS.length)];
  }
  return code;
}

function hydrateCircle(db, row) {
  const members = db
    .prepare(
      `SELECT u.id, u.name, u.role, m.joined_at
       FROM social_circle_members m
       JOIN users u ON u.id = m.user_id
       WHERE m.circle_id = ?
       ORDER BY m.joined_at ASC`
    )
    .all(row.id)
    .map((m) => ({
      id: m.id,
      name: m.name,
      role: m.role,
      joinedAt: m.joined_at,
    }));

  const lastMsg = db
    .prepare(
      `SELECT user_name, text, created_at
       FROM social_circle_messages
       WHERE circle_id = ?
       ORDER BY created_at DESC
       LIMIT 1`
    )
    .get(row.id);

  return {
    id: row.id,
    matchId: row.match_id,
    name: row.name,
    inviteCode: row.invite_code,
    creatorId: row.creator_id,
    createdAt: row.created_at,
    maxMembers: MAX_CIRCLE_MEMBERS,
    memberCount: members.length,
    members,
    lastMessage: lastMsg
      ? {
          userName: lastMsg.user_name,
          text: lastMsg.text,
          createdAt: lastMsg.created_at,
        }
      : null,
  };
}

export function listUserCircles(db, matchId, userId) {
  const rows = db
    .prepare(
      `SELECT c.*
       FROM social_circles c
       JOIN social_circle_members m ON m.circle_id = c.id
       WHERE c.match_id = ? AND m.user_id = ?
       ORDER BY c.created_at DESC`
    )
    .all(matchId, userId);

  return rows.map((row) => hydrateCircle(db, row));
}

export function createCircle(db, { matchId, name, creatorId }) {
  const cleanName = String(name || '').trim();
  if (cleanName.length < 2 || cleanName.length > 40) {
    return { status: 400, error: 'Circle name must be between 2 and 40 characters.' };
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  let inviteCode = generateInviteCode();

  for (let i = 0; i < 6; i++) {
    const exists = db
      .prepare('SELECT id FROM social_circles WHERE invite_code = ?')
      .get(inviteCode);
    if (!exists) break;
    inviteCode = generateInviteCode();
  }

  db.prepare(
    `INSERT INTO social_circles (id, match_id, name, invite_code, creator_id, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(id, matchId, cleanName, inviteCode, creatorId, now);

  db.prepare(
    `INSERT INTO social_circle_members (circle_id, user_id, joined_at)
     VALUES (?, ?, ?)`
  ).run(id, creatorId, now);

  const row = db.prepare('SELECT * FROM social_circles WHERE id = ?').get(id);
  return { status: 201, circle: hydrateCircle(db, row) };
}

export function joinCircleByCode(db, { matchId, inviteCode, userId }) {
  const cleanCode = String(inviteCode || '').trim().toUpperCase();
  if (!/^[A-Z0-9]{4,10}$/.test(cleanCode)) {
    return { status: 400, error: 'Enter a valid 6-character invite code.' };
  }

  const row = db
    .prepare('SELECT * FROM social_circles WHERE match_id = ? AND invite_code = ?')
    .get(matchId, cleanCode);
  if (!row) {
    return { status: 404, error: 'No circle found with that invite code for this match.' };
  }

  const already = db
    .prepare('SELECT user_id FROM social_circle_members WHERE circle_id = ? AND user_id = ?')
    .get(row.id, userId);
  if (already) {
    return { status: 200, circle: hydrateCircle(db, row), alreadyMember: true };
  }

  const countRow = db
    .prepare('SELECT COUNT(*) AS cnt FROM social_circle_members WHERE circle_id = ?')
    .get(row.id);
  if (Number(countRow?.cnt || 0) >= MAX_CIRCLE_MEMBERS) {
    return {
      status: 409,
      error: `This circle is full (max ${MAX_CIRCLE_MEMBERS} friends).`,
    };
  }

  db.prepare(
    `INSERT INTO social_circle_members (circle_id, user_id, joined_at)
     VALUES (?, ?, ?)`
  ).run(row.id, userId, new Date().toISOString());

  return { status: 200, circle: hydrateCircle(db, row), alreadyMember: false };
}

export function isCircleMember(db, circleId, userId, matchId) {
  if (matchId) {
    const row = db
      .prepare(
        `SELECT m.user_id
         FROM social_circle_members m
         JOIN social_circles c ON c.id = m.circle_id
         WHERE m.circle_id = ? AND m.user_id = ? AND c.match_id = ?`
      )
      .get(circleId, userId, matchId);
    return Boolean(row);
  }
  const row = db
    .prepare('SELECT user_id FROM social_circle_members WHERE circle_id = ? AND user_id = ?')
    .get(circleId, userId);
  return Boolean(row);
}

export function getCircleMessages(db, circleId, limit = 60) {
  const safeLimit = Math.min(100, Math.max(1, Number(limit || 60)));
  const rows = db
    .prepare(
      `SELECT id, circle_id, user_id, user_name, user_role, text, created_at
       FROM social_circle_messages
       WHERE circle_id = ?
       ORDER BY created_at DESC
       LIMIT ?`
    )
    .all(circleId, safeLimit);

  return rows.reverse().map((r) => ({
    id: r.id,
    circleId: r.circle_id,
    userId: r.user_id,
    userName: r.user_name,
    userRole: r.user_role,
    text: r.text,
    createdAt: r.created_at,
  }));
}

export function leaveCircle(db, circleId, userId, matchId) {
  if (matchId) {
    const circle = db
      .prepare('SELECT id FROM social_circles WHERE id = ? AND match_id = ?')
      .get(circleId, matchId);
    if (!circle) return { left: false };
  }
  const res = db
    .prepare('DELETE FROM social_circle_members WHERE circle_id = ? AND user_id = ?')
    .run(circleId, userId);
  if (!res.changes) return { left: false };

  // Clean up empty circles automatically
  const leftCount = db
    .prepare('SELECT COUNT(*) AS cnt FROM social_circle_members WHERE circle_id = ?')
    .get(circleId);
  if (Number(leftCount?.cnt || 0) === 0) {
    db.prepare('DELETE FROM social_circles WHERE id = ?').run(circleId);
  }
  return { left: true };
}
