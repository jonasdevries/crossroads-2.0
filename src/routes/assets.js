import express from 'express';
import { asyncHandler } from '../lib/asyncHandler.js';
import { getEnumLabels } from '../db/enums.js';`
import { requireAuth } from '../middleware/auth.js';`
import db from '../db/db.js';
import {previousRequireAuth} from "../middleware/auth.js";

const router = express.Router();

/**
 * 📘 GET /assets?search=&ticker=&type=&limit=20&offset=0
 */
router.get('/', previousRequireAuth, asyncHandler(async (req, res) => {
    const search = (req.query.search ?? '').toString().trim();
    const ticker = (req.query.ticker ?? '').toString().trim().toUpperCase();
    const typeQ  = (req.query.type   ?? '').toString().trim();
    const limit  = Math.min(100, Math.max(1, parseInt(req.query.limit ?? '20', 10) || 20));
    const offset = Math.max(0, parseInt(req.query.offset ?? '0', 10) || 0);

    const where  = [];
    const params = [];

    if (search) {
        params.push(search);
        where.push(
            `(a.ticker ILIKE '%'||$${params.length}||'%' OR a.name ILIKE '%'||$${params.length}||'%' OR a.unique_symbol ILIKE '%'||$${params.length}||'%')`
        );
    }
    if (ticker) {
        params.push(ticker);
        where.push(`a.ticker = $${params.length}`);
    }
    if (typeQ) {
        const allowed = await getEnumLabels('asset_type');
        const match = allowed.find(v => v.toLowerCase() === typeQ.toLowerCase());
        if (!match) {
            return res.status(400).json({ error: 'Validatiefout: ongeldige asset type', allowed, received: typeQ });
        }
        params.push(match);
        where.push(`a.type = $${params.length}::public.asset_type`);
    }

    const sql = `
        SELECT a.id, a.type, a.ticker, a.name, a.quote_ccy, a.mic, a.unique_symbol
        FROM public.assets a
            ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
        ORDER BY a.name ASC
        LIMIT $${params.push(limit)} OFFSET $${params.push(offset)}
    `;
    const { rows } = await db.query(sql, params);
    res.json({ message: 'Assets succesvol opgehaald', data: rows });
}));

/**
 * 📗 GET /assets/:id  (+listings)
 */
router.get('/:id', asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (!/^\d+$/.test(id)) {
        return res.status(400).json({ error: `Validatiefout: ongeldige asset id ${id}` });
    }

    const sql = `
        SELECT a.*,
               COALESCE(
                       (SELECT json_agg(li ORDER BY li.mic) FROM public.listings li WHERE li.asset_id = a.id),
                       '[]'::json
               ) AS listings
        FROM public.assets a
        WHERE a.id = $1
    `;
    const { rows } = await db.query(sql, [id]);
    if (rows.length === 0) return res.status(404).json({ error: `Niet gevonden: asset met id=${id}` });
    res.json({ message: 'Asset succesvol opgehaald', data: rows[0] });
}));

/**
 * 📙 POST /assets
 */
router.post('/', previousRequireAuth, asyncHandler(async (req, res) => {
    // ...bovenaan in handler:
    let { type, ticker, name, quote_ccy, mic, unique_symbol } = req.body ?? {};

    // normaliseer NIET vooraf; eerst raw valideren
    const rawName  = typeof name === 'string' ? name.trim() : '';
    const rawTicker = typeof ticker === 'string' ? ticker.trim() : '';
    const rawMic    = typeof mic === 'string' ? mic.trim() : '';
    const rawCcy    = typeof quote_ccy === 'string' ? quote_ccy.trim() : '';
    const rawUsym   = typeof unique_symbol === 'string' ? unique_symbol.trim() : '';
    const rawType   = typeof type === 'string' ? type.trim() : '';

    // basis checks
    if (!rawName || !rawCcy || !rawType) {
        return res.status(400).json({ error: 'Validatiefout: naam, type en quote_ccy zijn verplicht' });
    }
    // Strikte uppercase-validatie ZONDER vooraf uppercase te doen
    if (!/^[A-Z]{3}$/.test(rawCcy)) {
        return res.status(400).json({ error: 'Validatiefout: quote_ccy moet 3 hoofdletters zijn (bv. EUR, USD)' });
    }
    // overige checks
    if (rawMic && !/^[A-Z0-9]{4}$/.test(rawMic)) {
        return res.status(400).json({ error: 'Validatiefout: mic moet 4 tekens (A-Z/0-9), bv. XNYS' });
    }
    if (rawTicker && !/^[A-Z0-9.\-]{1,10}$/.test(rawTicker)) {
        return res.status(400).json({ error: 'Validatiefout: ongeldige ticker (max 10, A-Z/0-9/./-)' });
    }

    // Pas NA validatie normaliseren voor opslag (duidelijk andere variabelen)
    const allowed = await getEnumLabels('asset_type');
    const match = allowed.find(v => v.toLowerCase() === rawType.toLowerCase());
    if (!match) {
        return res.status(400).json({ error: 'Validatiefout: ongeldige asset type', allowed, received: rawType });
    }
    const dbType = match; // <-- exact enum label uit DB (lowercase)
    const dbName   = rawName;
    const dbTicker = rawTicker ? rawTicker.toUpperCase() : null;
    const dbMic    = rawMic ? rawMic.toUpperCase() : null;
    const dbCcy    = rawCcy;                  // al uppercase vanwege regex
    const dbUsym   = rawUsym || null;

    try {
        const sql = dbUsym
            ? `
      INSERT INTO public.assets (type, ticker, name, quote_ccy, mic, unique_symbol)
      VALUES ($1::public.asset_type, $2, $3, $4, $5, $6)
      ON CONFLICT (unique_symbol) DO NOTHING
      RETURNING id, type, ticker, name, quote_ccy, mic, unique_symbol
    `
            : `
      INSERT INTO public.assets (type, ticker, name, quote_ccy, mic, unique_symbol)
      VALUES ($1::public.asset_type, $2, $3, $4, $5, $6)
      RETURNING id, type, ticker, name, quote_ccy, mic, unique_symbol
    `;

        const params = [dbType, dbTicker, dbName, dbCcy, dbMic, dbUsym];

        const { rows } = await db.query(sql, params);
        if (dbUsym && rows.length === 0) {
            return res.status(409).json({ error: 'Conflict: asset met dit unique_symbol bestaat al' });
        }
        const row = rows[0];
        return res.status(201).set('Location', `/assets/${row.id}`).json({ ok: true, data: row });

    } catch (err) {
        // Log even tijdelijk om te zien wat er gebeurt
        if (process.env.DEBUG_HTTP === '1') {
            console.error('[assets:post:error]', { code: err.code, detail: err.detail, message: err.message });
        }

        if (err.code === '22P02' && /asset_type/i.test(err.message || '')) {
            const allowed = await getEnumLabels('asset_type');
            return res.status(400).json({ error: 'Validatiefout: ongeldige asset type', allowed, detail: err.message });
        }
        if (err.code === '23505') {
            return res.status(409).json({ error: 'Conflict: asset bestaat al', detail: err.detail });
        }
        if (err.code === '23503') {
            // FK violation (bv. onbekende valuta)
            return res.status(422).json({ error: 'FK violation', detail: err.detail });
        }
        throw err;
    }

}));

/**
 * 📕 DELETE /assets/:id
 */
router.delete('/:id', previousRequireAuth, asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (!/^\d+$/.test(id)) {
        return res.status(400).json({ error: `Validatiefout: ongeldige asset id ${id}` });
    }

    const del = await db.query(
        'DELETE FROM public.assets WHERE id = $1 RETURNING id, type, ticker, name, quote_ccy, mic, unique_symbol',
        [id]
    );

    if (del.rowCount === 0) {
        return res.status(404).json({ error: `Niet gevonden: asset met id=${id}` });
    }
    res.json({ message: `Asset met id=${id} is verwijderd`, data: del.rows[0] });
}));

export default router;
