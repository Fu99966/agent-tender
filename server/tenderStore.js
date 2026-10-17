import crypto from "node:crypto";

export const tokenHash = (token) => crypto.createHash("sha256").update(token).digest("hex");
const copy = (value) => structuredClone(value);

export async function createTenderStore(databaseUrl = process.env.DATABASE_URL) {
  if (!databaseUrl) {
    const tenders = new Map();
    const keys = new Map();
    return {
      durable: false,
      async create(document, key) {
        if (key && keys.has(key)) return copy(tenders.get(keys.get(key)));
        tenders.set(document.id, copy(document));
        if (key) keys.set(key, document.id);
        return copy(document);
      },
      async get(id) { return copy(tenders.get(id) ?? null); },
      async update(id, mutate) {
        const current = tenders.get(id);
        if (!current) return null;
        const next = await mutate(copy(current));
        tenders.set(id, copy(next));
        return copy(next);
      },
      async close() {},
    };
  }

  const { Pool } = await import("pg");
  const pool = new Pool({ connectionString: databaseUrl, max: 5 });
  await pool.query(`
    CREATE TABLE IF NOT EXISTS tenders (
      id TEXT PRIMARY KEY,
      idempotency_key TEXT UNIQUE,
      document JSONB NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  return {
    durable: true,
    async create(document, key) {
      const result = await pool.query(
        `INSERT INTO tenders (id, idempotency_key, document) VALUES ($1, $2, $3)
         ON CONFLICT (idempotency_key) DO UPDATE SET idempotency_key = EXCLUDED.idempotency_key
         RETURNING document`,
        [document.id, key || null, document],
      );
      return result.rows[0].document;
    },
    async get(id) {
      const result = await pool.query("SELECT document FROM tenders WHERE id = $1", [id]);
      return result.rows[0]?.document ?? null;
    },
    async update(id, mutate) {
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        const current = await client.query("SELECT document FROM tenders WHERE id = $1 FOR UPDATE", [id]);
        if (!current.rows[0]) { await client.query("ROLLBACK"); return null; }
        const next = await mutate(current.rows[0].document);
        await client.query("UPDATE tenders SET document = $2 WHERE id = $1", [id, next]);
        await client.query("COMMIT");
        return next;
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally { client.release(); }
    },
    async close() { await pool.end(); },
  };
}
