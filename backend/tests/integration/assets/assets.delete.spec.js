import request from 'supertest';
import app from '../../../src/server.js';
import db, { closePool } from '../../../src/db/db.js';

const API = () => request(app);
const uniq = (p='X') => `${p}-${Math.random().toString(36).slice(2,10)}`;

async function login() {
    const email = process.env.TEST_USER_EMAIL || 'tester@example.com';
    const password = process.env.TEST_USER_PASSWORD || 'Passw0rd!';
    const res = await API().post('/auth/login').send({ email, password }).expect(200);
    return res.body.access_token; // <-- string
}

async function createAsset(jwt, overrides = {}) {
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

    // zonder token → 401 (sanity)
    await API().post('/assets').send(payload).expect(401);

    const res = await API()
        .post('/assets')
        .set('Authorization', `Bearer ${jwt}`) // <-- juiste header
        .send(payload)
        .expect(201);

    return { id: Number(res.body.data.id), unique_symbol, payload };
}

describe('API /assets — DELETE', () => {
    let jwt;

    beforeAll(async () => {
        jwt = await login();
    });

    afterAll(async () => {
        await db.query(`DELETE FROM public.assets WHERE unique_symbol LIKE 'TEST-%'`);
        await closePool();
    });

    it('DELETE /assets/:id — 200 en daarna 404', async () => {
        const { id } = await createAsset(jwt);
        await API().delete(`/assets/${id}`).set('Authorization', `Bearer ${jwt}`).expect(200);
        await API().delete(`/assets/${id}`).set('Authorization', `Bearer ${jwt}`).expect(404);
    });

    it('DELETE /assets/:id — 400 bij ongeldige id', async () => {
        await API().delete('/assets/abc').set('Authorization', `Bearer ${jwt}`).expect(400);
    });

    it('DELETE /assets/:id — 404 wanneer asset niet bestaat', async () => {
        await API().delete('/assets/99999999').set('Authorization', `Bearer ${jwt}`).expect(404);
    });
});
