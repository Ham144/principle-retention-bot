import { createClient } from '@libsql/client';

const client = createClient({
  url: process.env.DATABASE_URL || 'file:local.db',
  authToken: process.env.DATABASE_AUTH_TOKEN
});

export async function initDb() {
  // 1. Threads Table
  await client.execute(`
    CREATE TABLE IF NOT EXISTS threads (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      status TEXT NOT NULL, -- 'active', 'cold', 'sandbox'
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      quarantine_until TEXT
    )
  `);

  // 2. Principles Table
  await client.execute(`
    CREATE TABLE IF NOT EXISTS principles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      thread_id TEXT NOT NULL,
      content TEXT NOT NULL,
      interval_days INTEGER DEFAULT 1,
      next_review_at TEXT DEFAULT CURRENT_TIMESTAMP,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      last_reviewed_at TEXT,
      FOREIGN KEY (thread_id) REFERENCES threads(id) ON DELETE CASCADE
    )
  `);

  // 3. Context Logs Table
  await client.execute(`
    CREATE TABLE IF NOT EXISTS context_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      thread_id TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (thread_id) REFERENCES threads(id) ON DELETE CASCADE
    )
  `);

  // 4. Bot State Table (For Serverless state persistence)
  await client.execute(`
    CREATE TABLE IF NOT EXISTS bot_state (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    )
  `);

  // Seed default core threads
  const defaultThreads = [
    { id: 'pethalvoid', name: 'AI Agency Pethalvoid', status: 'active' },
    { id: 'nutra', name: 'Dropshipping/Maklon Nutra', status: 'active' },
    { id: 'career-search', name: 'Cari Kerja Luar Negeri (AI Eng)', status: 'active' },
    { id: 'personal', name: 'Personal (Life & Health)', status: 'cold' }
  ];

  for (const t of defaultThreads) {
    const res = await client.execute({
      sql: `SELECT id FROM threads WHERE id = ?`,
      args: [t.id]
    });
    if (res.rows.length === 0) {
      await client.execute({
        sql: `INSERT INTO threads (id, name, status) VALUES (?, ?, ?)`,
        args: [t.id, t.name, t.status]
      });
    }
  }
}

// Thread Operations
export async function getThread(id) {
  const res = await client.execute({
    sql: `SELECT * FROM threads WHERE id = ?`,
    args: [id]
  });
  return res.rows[0];
}

export async function getAllThreads() {
  const res = await client.execute(`SELECT * FROM threads`);
  return res.rows;
}

export async function getActiveThreads() {
  const res = await client.execute(`SELECT * FROM threads WHERE status = 'active'`);
  return res.rows;
}

export async function createThread(id, name, status = 'sandbox', quarantineDays = 0) {
  const formattedId = id.toLowerCase().replace(/\s+/g, '-');
  let quarantineUntil = null;
  if (quarantineDays > 0) {
    const date = new Date();
    date.setDate(date.getDate() + quarantineDays);
    quarantineUntil = date.toISOString();
  }
  return client.execute({
    sql: `INSERT INTO threads (id, name, status, quarantine_until) VALUES (?, ?, ?, ?)`,
    args: [formattedId, name, status, quarantineUntil]
  });
}

export async function updateThreadStatus(id, status) {
  return client.execute({
    sql: `UPDATE threads SET status = ?, quarantine_until = NULL WHERE id = ?`,
    args: [status, id]
  });
}

export async function updateThreadName(id, name) {
  return client.execute({
    sql: `UPDATE threads SET name = ? WHERE id = ?`,
    args: [name, id]
  });
}

export async function getExpiredSandboxThreads() {
  const res = await client.execute(`
    SELECT * FROM threads 
    WHERE status = 'sandbox' AND quarantine_until <= CURRENT_TIMESTAMP
  `);
  return res.rows;
}

export async function deleteThread(id) {
  return client.execute({
    sql: `DELETE FROM threads WHERE id = ?`,
    args: [id]
  });
}

// Principle Operations
export async function getPrinciple(id) {
  const res = await client.execute({
    sql: `SELECT * FROM principles WHERE id = ?`,
    args: [id]
  });
  return res.rows[0];
}

export async function addPrinciple(threadId, content) {
  return client.execute({
    sql: `INSERT INTO principles (thread_id, content, next_review_at) VALUES (?, ?, CURRENT_TIMESTAMP)`,
    args: [threadId, content]
  });
}

export async function deletePrinciple(id) {
  return client.execute({
    sql: `DELETE FROM principles WHERE id = ?`,
    args: [id]
  });
}

export async function getPrinciplesByThread(threadId) {
  const res = await client.execute({
    sql: `SELECT * FROM principles WHERE thread_id = ?`,
    args: [threadId]
  });
  return res.rows;
}

export async function getAllPrinciples() {
  const res = await client.execute(`SELECT * FROM principles`);
  return res.rows;
}

export async function getPrinciplesForReview() {
  const res = await client.execute(`
    SELECT p.*, t.name as thread_name 
    FROM principles p
    JOIN threads t ON p.thread_id = t.id
    WHERE p.next_review_at <= CURRENT_TIMESTAMP
  `);
  return res.rows;
}

export async function updatePrincipleReview(id, intervalDays) {
  const nextReview = new Date();
  nextReview.setDate(nextReview.getDate() + intervalDays);
  return client.execute({
    sql: `UPDATE principles SET interval_days = ?, next_review_at = ?, last_reviewed_at = CURRENT_TIMESTAMP WHERE id = ?`,
    args: [intervalDays, nextReview.toISOString(), id]
  });
}

export async function updatePrincipleContent(id, newContent) {
  return client.execute({
    sql: `UPDATE principles SET content = ? WHERE id = ?`,
    args: [newContent, id]
  });
}

// Log Operations
export async function addLog(threadId, content) {
  return client.execute({
    sql: `INSERT INTO context_logs (thread_id, content) VALUES (?, ?)`,
    args: [threadId, content]
  });
}

export async function getLogsByThread(threadId, limit = 5) {
  const res = await client.execute({
    sql: `SELECT * FROM context_logs WHERE thread_id = ? ORDER BY created_at DESC LIMIT ?`,
    args: [threadId, limit]
  });
  return res.rows;
}

// State Operations (for serverless persistence)
export async function getBotState(key) {
  const res = await client.execute({
    sql: `SELECT value FROM bot_state WHERE key = ?`,
    args: [key]
  });
  if (res.rows.length === 0) return null;
  try {
    return JSON.parse(res.rows[0].value);
  } catch (_) {
    return res.rows[0].value;
  }
}

export async function setBotState(key, value) {
  const serialized = JSON.stringify(value);
  return client.execute({
    sql: `INSERT INTO bot_state (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    args: [key, serialized]
  });
}

