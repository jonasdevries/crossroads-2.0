import { Router } from 'express';
import db from "../db/db.js";
import { asyncHandler } from '../lib/asyncHandler.js';

const router = Router();

/**
 * GET /portfolio/positions?user_email=...&as_of=2025-01-01T00:00:00Z
 * Eenvoudige net-position per asset (buy/transfer_in +, sell/transfer_out -)
 */
router.get('/positions', asyncHandler(async (req, res) => {
    const { user_email, as_of } = req.query;
    if (!user_email) return res.status(400).json({ ok:false, error:'missing', fields:['user_email'] });

    const { rows } = await db.query(
        `
    WITH tx AS (
      SELECT t.*
      FROM public.transactions t
      JOIN public.users u ON u.id = t.user_id
      WHERE u.email = $1
        AND ($2::timestamptz IS NULL OR t.traded_at <= $2::timestamptz)
    )
    SELECT
      a.id AS asset_id,
      a.name,
      a.ticker,
      SUM(
        CASE
          WHEN t.type IN ('buy','transfer_in','dividend_reinvest') THEN COALESCE(t.quantity,0)
          WHEN t.type IN ('sell','transfer_out') THEN -COALESCE(t.quantity,0)
          ELSE 0
        END
      )::numeric AS position_qty
    FROM tx t
    JOIN public.assets a ON a.id = t.asset_id
    GROUP BY a.id, a.name, a.ticker
    HAVING SUM(
      CASE
        WHEN t.type IN ('buy','transfer_in','dividend_reinvest') THEN COALESCE(t.quantity,0)
        WHEN t.type IN ('sell','transfer_out') THEN -COALESCE(t.quantity,0)
        ELSE 0
      END
    ) <> 0
    ORDER BY a.name
    `,
        [user_email, as_of ?? null]
    );

    res.json({ ok:true, items: rows });
}));

export default router;
