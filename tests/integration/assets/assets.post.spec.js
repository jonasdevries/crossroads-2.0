import request from 'supertest';
import app from '../../../src/server.js';
import db, { closePool } from '../../../src/db/db.js';
import { getEnumLabels } from '../../../src/db/enums.js';

const API = () => request(app);
const uniq = (p='X') => `${p}-${Math.random().toString(36).slice(2,10)}`;

describe('API /assets — POST', () => {
    let jwt;

    beforeAll(async () => {
        jwt = await login();
    });

    afterAll(async () => {
        await db.query(`DELETE FROM public.assets WHERE unique_symbol LIKE 'TEST-%'`);
        await closePool();
    });

    async function login() {
        const email = process.env.TEST_USER_EMAIL || 'tester@example.com';
        const password = process.env.TEST_USER_PASSWORD || 'Passw0rd!';
        const res = await API().post('/auth/login').send({ email, password }).expect(200);
        return res.body.access_token;
    }

    const createAsset = async (jwtToken, overrides = {}) => {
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

        // sanity: zonder token → 401
        await API().post('/assets').send(payload).expect(401);

        // met token → 201
        const res = await API()
            .post('/assets')
            .set('Authorization', `Bearer ${jwtToken}`)
            .send(payload)
            .expect(201);

        return { id: Number(res.body.data.id), unique_symbol, payload, res };
    };

    it('201 — maakt asset aan en zet Location header', async () => {
        const { id, unique_symbol, res } = await createAsset(jwt); // <-- jwt meegeven
        expect(id).toBeGreaterThan(0);
        expect(res.headers.location).toMatch(/^\/assets\/\d+$/);

        const { rows } = await db.query(
            'select id, unique_symbol from public.assets where id=$1', [id]
        );
        expect(rows).toHaveLength(1);
        expect(rows[0].unique_symbol).toBe(unique_symbol);
    });

    it('409 — duplicate unique_symbol (ON CONFLICT)', async () => {
        const { unique_symbol } = await createAsset(jwt); // <-- jwt meegeven
        const r = await API()
            .post('/assets')
            .set('Authorization', `Bearer ${jwt}`) // <-- auth
            .send({ type: 'equity', name: 'Dupe', quote_ccy: 'USD', mic: 'XNYS', unique_symbol })
            .expect(409);
        expect(String(r.body.error)).toMatch(/Conflict/i);
    });

    it('400 — ontbrekend type', async () => {
        await API()
            .post('/assets')
            .set('Authorization', `Bearer ${jwt}`) // <-- auth
            .send({
                ticker: 'TST', name: 'Zonder Type', quote_ccy: 'USD', mic: 'XNYS',
                unique_symbol: `TEST-NOTYPE-${uniq()}`
            })
            .expect(400);
    });

    it('400 — type = null', async () => {
        await API()
            .post('/assets')
            .set('Authorization', `Bearer ${jwt}`) // <-- auth
            .send({
                type: null, ticker: 'TST', name: 'Null Type', quote_ccy: 'USD', mic: 'XNYS',
                unique_symbol: `TEST-NULLTYPE-${uniq()}`
            })
            .expect(400);
    });

    it('400 — ongeldige type (pre-validatie enum)', async () => {
        const r = await API()
            .post('/assets')
            .set('Authorization', `Bearer ${jwt}`) // <-- auth
            .send({
                type: 'EquityX', ticker: 'TST', name: 'Bad Type', quote_ccy: 'USD', mic: 'XNYS',
                unique_symbol: `TEST-BADTYPE-${uniq()}`
            })
            .expect(400);
        const allowedTypes = await getEnumLabels('asset_type');
        expect(r.body.allowed).toEqual(allowedTypes);
    });

    it('400 — ongeldige quote_ccy (lowercase)', async () => {
        await API()
            .post('/assets')
            .set('Authorization', `Bearer ${jwt}`) // <-- auth
            .send({
                type: 'equity', ticker: 'TST', name: 'Bad CCY', quote_ccy: 'usd', mic: 'XNYS',
                unique_symbol: `TEST-BADCCY-${uniq()}`
            })
            .expect(400);
    });

    it('400 — ongeldige mic en ticker patroon', async () => {
        await API()
            .post('/assets')
            .set('Authorization', `Bearer ${jwt}`) // <-- auth
            .send({
                type: 'equity', ticker: 'TOO-LONG-TICKER-123', name: 'Bad MIC/Ticker',
                quote_ccy: 'USD', mic: 'XNY$', unique_symbol: `TEST-BADMIC-${uniq()}`
            })
            .expect(400);
    });
});
