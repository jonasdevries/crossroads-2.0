import { Pool } from "pg";

let pool;

function buildConfig() {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error('DATABASE_URL is undefined. Set it in .env.test and ensure dotenv/config runs.');
    const cfg = { connectionString: url };
    const wantSsl = process.env.DATABASE_SSL === '1' || process.env.PGSSLMODE === 'require';
    if (wantSsl) cfg.ssl = { rejectUnauthorized: false };
    return cfg;
}

export async function query(text, params = []) {
    const p = getPool();           // 👈 garandeer initialisatie
    const t0 = Date.now();
    try {
        const res = await p.query(text, params);
        if (process.env.DEBUG_SQL === '1') {
            console.log('[sql]', { text, params, rows: res.rowCount, ms: Date.now() - t0 });
        }
        return res;
    } catch (e) {
        console.error('[sql:error]', {
            text,
            params,
            ms: Date.now() - t0,
            code: e.code,
            detail: e.detail,
            table: e.table,
            constraint: e.constraint,
            hint: e.hint,
            message: e.message,
            stack: e.stack,
        });
        throw e;
    }
}

export function getPool() {
    if (!pool) {
        pool = new Pool(buildConfig());
        pool.on('error', (err) => console.error('[pg pool error]', err?.message || err));
    }
    return pool;
}
export async function closePool() {
    if (pool) { await pool.end(); pool = null; }
}
export default { getPool, query, closePool };
