import express from 'express';
import { asyncHandler } from '../lib/asyncHandler.js';
import { ASSET_TYPES } from '../constants/assetTypes.js';
import {getEnumLabels} from "../db/enums.js";
import db from "../db/db.js";


/**
 * Router factory — geef je pg Pool mee
 * usage in server.js:  app.use('/assets', assetsRoutes(getPool()))
 */

    const router = express.Router();

    // Maak een Set van lowercase waarden (eenmalig bovenin file)
    const ALLOWED_TYPES = new Set(ASSET_TYPES.map(t => String(t).toLowerCase()));

    // 📘 GET /assets?search=&ticker=&type=&limit=20&offset=0
    router.get(
        '/',
        asyncHandler(async (req, res) => {
            const search = (req.query.search ?? '').toString().trim();
            const ticker = (req.query.ticker ?? '').toString().trim();
            const type = (req.query.type ?? '').toString().trim();
            const limit = Math.min(100, Math.max(1, parseInt(req.query.limit ?? '20', 10) || 20));
            const offset = Math.max(0, parseInt(req.query.offset ?? '0', 10) || 0);

            const where = [];
            const params = [];

            if (search) {
                params.push(search);
                where.push(`(a.ticker ILIKE '%'||$${params.length}||'%' OR a.name ILIKE '%'||$${params.length}||'%' OR a.unique_symbol ILIKE '%'||$${params.length}||'%')`);
            }
            if (ticker) {
                params.push(ticker);
                where.push(`a.ticker = $${params.length}`);
            }
            if (type) {
                params.push(type);
                where.push(`a.type = $${params.length}`);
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
        })
    );

    // 📗 GET /assets/:id (+listings)
    router.get(
        '/:id',
        asyncHandler(async (req, res) => {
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

            // In GET /
            const { rows } = await pool.query(sql, params);
            if (process.env.DEBUG_HTTP === '1') {
                console.log('[assets:list]', JSON.stringify({ params, count: rows.length }));
            }

            if (rows.length === 0) {
                return res.status(404).json({ error: `Niet gevonden: asset met id=${id}` });
            }
            res.json({ message: 'Asset succesvol opgehaald', data: rows[0] });
        })
    );

    // 📙 POST /api/assets
    router.post('/', asyncHandler(async (req, res) => {
        let { type, ticker, name, quote_ccy, mic, unique_symbol } = req.body ?? {};

        // normalisatie
        name = (name ?? '').trim();
        ticker = (ticker ?? '').trim().toUpperCase() || null;
        mic = (mic ?? '').trim().toUpperCase() || null;
        quote_ccy = (quote_ccy ?? '').trim().toUpperCase();
        unique_symbol = (unique_symbol ?? '').trim() || null;
        type = type ? String(type).trim() : null;

        // basis checks
        if (!name || !quote_ccy) {
            return res.status(400).json({ error: 'Validatiefout: naam en quote_ccy zijn verplicht' });
        }
        if (!/^[A-Z]{3}$/.test(quote_ccy)) {
            return res.status(400).json({ error: 'Validatiefout: quote_ccy moet 3 hoofdletters zijn (bv. EUR, USD)' });
        }
        if (mic && !/^[A-Z0-9]{4}$/.test(mic)) {
            return res.status(400).json({ error: 'Validatiefout: mic moet 4 tekens (A-Z/0-9), bv. XNYS' });
        }
        if (ticker && !/^[A-Z0-9.\-]{1,10}$/.test(ticker)) {
            return res.status(400).json({ error: 'Validatiefout: ongeldige ticker (max 10 tekens, A-Z/0-9/./-)' });
        }

        // ✅ enum-waarden uit DB ophalen en pre-valideren (case-insensitive)
        if (type) {
            const allowed = await getEnumLabels('asset_type');              // bv. ['equity','etf',...]
            const allowedSet = new Set(allowed.map(v => v.toLowerCase()));
            if (!allowedSet.has(type.toLowerCase())) {
                return res.status(400).json({
                    error: 'Validatiefout: ongeldige asset type',
                    allowed,               // handig voor frontend
                    received: type,
                });
            }
            // normaliseer naar exacte DB-label (lowercase)
            type = allowed.find(v => v.toLowerCase() === type.toLowerCase());
        }

        try {
            // Insert; DB blijft de enum afdwingen via ::public.asset_type
            const sql = unique_symbol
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
            const params = [type, ticker, name, quote_ccy, mic, unique_symbol];

            const { rows } = await db.query(sql, params);
            if (unique_symbol && rows.length === 0) {
                return res.status(409).json({ error: 'Conflict: asset met dit unique_symbol bestaat al' });
            }
            const row = rows[0];
            return res.status(201).set('Location', `/assets/${row.id}`).json({ ok: true, data: row });

        } catch (err) {
            // Safety-net: ongeldige enumwaarde → 22P02
            if (err.code === '22P02' && /asset_type/i.test(err.message || '')) {
                const allowed = await getEnumLabels('asset_type');
                return res.status(400).json({
                    error: 'Validatiefout: ongeldige asset type',
                    allowed,
                    detail: err.message,
                });
            }
            if (err.code === '23505') {
                return res.status(409).json({ error: 'Conflict: asset bestaat al', detail: err.detail });
            }
            if (err.code === '23503') {
                return res.status(422).json({ error: 'FK violation', detail: err.detail });
            }
            throw err;
        }
    }));


    // 📕 DELETE /assets/:id
    router.delete(
        '/:id',
        asyncHandler(async (req, res) => {
            const { id } = req.params;
            if (!/^\d+$/.test(id)) {
                return res.status(400).json({ error: `Validatiefout: ongeldige asset id ${id}` });
            }

            const del = await pool.query(
                'DELETE FROM public.assets WHERE id = $1 RETURNING id, type, ticker, name, quote_ccy, mic, unique_symbol',
                [id]
            );

            if (del.rowCount === 0) {
                return res.status(404).json({ error: `Niet gevonden: asset met id=${id}` });
            }
            res.json({ message: `Asset met id=${id} is verwijderd`, data: del.rows[0] });
        })
    );

export default router;
