import request from 'supertest';
import app from '../../../src/server.js';
import db, { closePool } from '../../../src/db/db.js';

const API = () => request(app);
const uniq = (p='X') => `${p}-${Math.random().toString(36).slice(2,10)}`;

const createAsset = async (overrides = {}) => {
    const unique_symbol = overrides.unique_symbol ?? `TEST-USYM-${uniq()}`;
    const payload = {
        type: 'equity',
        ticker: `T${uniq().slice(0,3).toUpperCase()}`,
        name: `Test Asset ${unique_symbol}`,
        quote_ccy: 'USD',
        mic: 'XNYS',
        unique_symbol,
        ...overrides,
    };
    const res = await API().post('/assets').send(payload);
    if (res.status !== 201) console.error('[createAsset failed]', res.status, res.body);
    expect(res.status).toBe(201);
    return { id: Number(res.body.data.id), unique_symbol, payload };
};

describe('API /assets — GET', () => {
    let equity;
    let etf;

    beforeAll(async () => {
        equity = await createAsset({ type: 'equity', name: `Alpha-${Date.now()}` });
        etf    = await createAsset({ type: 'ETF',    name: `Beta-${Date.now()}` });
    });

    afterAll(async () => {
        await db.query(`DELETE FROM public.assets WHERE unique_symbol LIKE 'TEST-%'`);
        await closePool();
    });

    it('GET /assets/:id — 200 detail', async () => {
        const r = await API().get(`/assets/${equity.id}`).expect(200);
        expect(Number(r.body.data.id)).toBe(equity.id);
        expect(Array.isArray(r.body.data.listings)).toBe(true);
    });

    it('GET /assets/:id — 400 ongeldige id', async () => {
        await API().get('/assets/abc').expect(400);
    });

    it('GET /assets/:id — 404 wanneer niet bestaat', async () => {
        await API().get('/assets/99999999').expect(404);
    });

    it('GET /assets — filter type=EQuItY + search op unique_symbol(equity)', async () => {
        const r = await API().get('/assets')
            .query({ type: 'EQuItY', search: equity.unique_symbol, limit: 100, offset: 0 })
            .expect(200);
        const ids = r.body.data.map(x => Number(x.id));
        expect(ids).toContain(equity.id);
        expect(ids).not.toContain(etf.id);
    });

    it('GET /assets — filter type=etf + search op unique_symbol(etf)', async () => {
        const r = await API().get('/assets')
            .query({ type: 'etf', search: etf.unique_symbol, limit: 100, offset: 0 })
            .expect(200);
        const ids = r.body.data.map(x => Number(x.id));
        expect(ids).toContain(etf.id);
        expect(ids).not.toContain(equity.id);
    });

    it('GET /assets — 400 bij ongeldige type filter', async () => {
        await API().get('/assets').query({ type: 'NOT-A-TYPE' }).expect(400);
    });

    it('GET /assets — paginatie (limit/offset)', async () => {
        const c1 = await createAsset();
        const c2 = await createAsset();
        const c3 = await createAsset();

        const all = await API().get('/assets').query({ search: 'TEST-USYM-' }).expect(200);
        const total = all.body.data.length;

        const page1 = await API().get('/assets').query({ search: 'TEST-USYM-', limit: 2, offset: 0 }).expect(200);
        const page2 = await API().get('/assets').query({ search: 'TEST-USYM-', limit: 2, offset: 2 }).expect(200);

        expect(page1.body.data.length).toBeLessThanOrEqual(2);
        expect(page2.body.data.length).toBeLessThanOrEqual(2);
        expect(page1.body.data.length + page2.body.data.length).toBeLessThanOrEqual(total);

        const seen = [...page1.body.data, ...page2.body.data].map(r => r.unique_symbol);
        expect(seen.some(s => [c1, c2, c3].some(c => c.unique_symbol === s))).toBe(true);
    });
});
