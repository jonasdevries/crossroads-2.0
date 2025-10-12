import { Router } from 'express';
import db from "../db/db.js";
import { asyncHandler } from '../lib/asyncHandler.js';

const router = Router();

/**
 * GET /transactions?user_email=...&asset_id=...&limit=50&offset=0
 */
router.get('/', asyncHandler(async (req, res) => {
    const { user_email, asset_id, limit = 50, offset = 0 } = req.query;

    const { rows } = await db.query(
        `
    SELECT t.*
    FROM public.transactions t
    JOIN public.users u ON u.id = t.user_id
    WHERE ($1::text IS NULL OR u.email = $1)
      AND ($2::int  IS NULL OR t.asset_id = $2::int)
    ORDER BY t.traded_at DESC, t.id DESC
    LIMIT $3 OFFSET $4
    `,
        [user_email ?? null, asset_id ?? null, Number(limit), Number(offset)]
    );

    res.json({ ok: true, items: rows });
}));

/**
 * POST /transactions
 * Body: { ext_id?, user_email, broker_name, location_name, unique_symbol, mic, type, quantity, price?, fee_amount?, fee_currency?, traded_at, note? }
 * Opzet: insert via subselects. Idempotent via ext_id indien meegegeven.
 */
router.post('/', asyncHandler(async (req, res) => {
    const b = req.body ?? {};
    const required = ['user_email','broker_name','location_name','unique_symbol','mic','type','quantity','traded_at'];
    const missing = required.filter(k => b[k] === undefined || b[k] === null || b[k] === '');
    if (missing.length) return res.status(400).json({ ok: false, error: 'missing', fields: missing });

    const ext = b.ext_id ?? null;

    const sql = ext
        ? `
      INSERT INTO public.transactions (
        ext_id, user_id, broker_id, location_id, asset_id, listing_id,
        type, quantity, price, fee_amount, fee_currency, traded_at, note
      )
      SELECT
        $1,
        u.id, b.id, l.id, a.id, li.id,
        $8::txn_type, $9::numeric, $10::numeric, $11::numeric, $12::text, $13::timestamptz, $14::text
      FROM public.users u
      JOIN public.brokers   b ON b.user_id = u.id AND b.name = $3
      JOIN public.locations l ON l.user_id = u.id AND l.broker_id = b.id AND l.name = $4
      JOIN public.assets    a ON a.unique_symbol = $5
      JOIN public.listings  li ON li.asset_id = a.id AND li.mic = $6
      WHERE u.email = $2
      ON CONFLICT (ext_id) DO UPDATE
      SET quantity  = EXCLUDED.quantity,
          price     = EXCLUDED.price,
          fee_amount= EXCLUDED.fee_amount,
          fee_currency = EXCLUDED.fee_currency,
          note      = EXCLUDED.note,
          traded_at = EXCLUDED.traded_at
      RETURNING id
    `
        : `
      INSERT INTO public.transactions (
        user_id, broker_id, location_id, asset_id, listing_id,
        type, quantity, price, fee_amount, fee_currency, traded_at, note
      )
      SELECT
        u.id, b.id, l.id, a.id, li.id,
        $7::txn_type, $8::numeric, $9::numeric, $10::numeric, $11::text, $12::timestamptz, $13::text
      FROM public.users u
      JOIN public.brokers   b ON b.user_id = u.id AND b.name = $3
      JOIN public.locations l ON l.user_id = u.id AND l.broker_id = b.id AND l.name = $4
      JOIN public.assets    a ON a.unique_symbol = $5
      JOIN public.listings  li ON li.asset_id = a.id AND li.mic = $6
      WHERE u.email = $2
      RETURNING id
    `;

    const params = ext
        ? [
            ext,
            b.user_email, b.broker_name, b.location_name, b.unique_symbol, b.mic,
            null, // placeholder
            b.type, b.quantity, b.price ?? null, b.fee_amount ?? 0, b.fee_currency ?? null, b.traded_at, b.note ?? null
        ]
        : [
            b.user_email, b.broker_name, b.location_name, b.unique_symbol, b.mic,
            null, // placeholder
            b.type, b.quantity, b.price ?? null, b.fee_amount ?? 0, b.fee_currency ?? null, b.traded_at, b.note ?? null
        ];

    const { rows } = await db.query(sql, params);
    res.status(201).json({ ok: true, id: rows[0]?.id ?? null });
}));

export default router;
