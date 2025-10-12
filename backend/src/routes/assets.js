import { Router } from 'express';
import { asyncHandler } from '../lib/asyncHandler.js';
import { query } from '../db/db.js';

const router = Router();

/**
 * GET /assets?search=hl&limit=20&offset=0
 */
router.get('/', asyncHandler(async (req, res) => {
    const search = (req.query.search ?? '').toString().trim();
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit ?? '20', 10) || 20));
    const offset = Math.max(0, parseInt(req.query.offset ?? '0', 10) || 0);

    const sql = `
    SELECT a.id, a.ticker, a.name, a.unique_symbol, a.type, a.quote_ccy, a.mic
    FROM public.assets a
    WHERE ($1 = '' OR a.ticker ILIKE '%'||$1||'%' OR a.name ILIKE '%'||$1||'%' OR a.unique_symbol ILIKE '%'||$1||'%')
    ORDER BY a.name ASC
    LIMIT $2 OFFSET $3
  `;
    const { rows } = await query(sql, [search, limit, offset]);
    res.json({ ok: true, items: rows });
}));

/**
 * GET /assets/:id
 */
router.get('/:id', asyncHandler(async (req, res) => {
    const id = parseInt(req.params.id, 10);
    if (!Number.isFinite(id)) return res.status(400).json({ ok:false, error:'bad_request', message:'id must be a number' });

    const sql = `
    SELECT a.*,
           (SELECT COALESCE(json_agg(li ORDER BY li.mic), '[]'::json)
            FROM public.listings li WHERE li.asset_id = a.id) AS listings
    FROM public.assets a
    WHERE a.id = $1
  `;
    const { rows } = await query(sql, [id]);
    if (rows.length === 0) return res.status(404).json({ ok:false, error:'asset_not_found' });
    res.json({ ok:true, item: rows[0] });
}));

export default router;
