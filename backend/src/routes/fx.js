import { Router } from 'express';
import db from "../db/db.js";
import { asyncHandler } from '../lib/asyncHandler.js';

const router = Router();

/**
 * GET /fx/convert?amount=100&from=EUR&to=USD&ts=2024-10-02T12:00:00Z&pivot=EUR
 */
router.get('/convert', asyncHandler(async (req, res) => {
    const { amount, from, to, ts, pivot = 'EUR' } = req.query;
    if (!amount || !from || !to) return res.status(400).json({ ok:false, error:'missing', fields:['amount','from','to'] });
    const { rows } = await db.query(
        `SELECT public.fx_convert($1::numeric, $2::char(3), $3::char(3), COALESCE($4::timestamptz, now()), $5::char(3)) AS out`,
        [amount, String(from).toUpperCase(), String(to).toUpperCase(), ts ?? null, String(pivot).toUpperCase()]
    );
    res.json({ ok:true, amount:Number(rows[0].out) });
}));

/**
 * GET /fx/latest?from=EUR&to=USD
 */
router.get('/latest', asyncHandler(async (req, res) => {
    const { from, to } = req.query;
    if (!from || !to) return res.status(400).json({ ok:false, error:'missing', fields:['from','to'] });
    const { rows } = await db.query(
        `SELECT ccy_from, ccy_to, ts, rate
     FROM public.fx_rates_latest
     WHERE ccy_from=$1::char(3) AND ccy_to=$2::char(3)`,
        [String(from).toUpperCase(), String(to).toUpperCase()]
    );
    if (rows.length === 0) return res.status(404).json({ ok:false, error:'fx_not_found' });
    res.json({ ok:true, quote: rows[0] });
}));

export default router;
