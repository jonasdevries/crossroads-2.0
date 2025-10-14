// tests/integration/api/auth.assets.flow.spec.js
import request from 'supertest';
import app from '../../../src/server.js';
import db, { closePool } from '../../../src/db/db.js';

// kleine helper voor unieke waarden
const uniq = (p='X') => `${p}-${Math.random().toString(36).slice(2,10)}`;
const API = () => request(app);

describe('Auth → JWT → beveiligde assets mutaties (end-to-end)', () => {
    let accessToken;        // JWT
    let createdId;          // asset id voor cleanup
    const email = process.env.TEST_USER_EMAIL;
    const password = process.env.TEST_USER_PASSWORD;

    beforeAll(async () => {
        if (!email || !password) {
            throw new Error('Zet TEST_USER_EMAIL en TEST_USER_PASSWORD in je test env (user moet bestaan in Supabase).');
        }
    });

    afterAll(async () => {
        // best effort cleanup (mocht delete test overslaan)
        if (createdId) {
            try { await db.query('DELETE FROM public.assets WHERE id = $1', [createdId]); } catch {}
        }
        await closePool();
    });

    it('POST /auth/login — inloggen met email/password → JWT ontvangen (200)', async () => {
        const res = await API()
            .post('/auth/login')
            .send({ email, password })
            .expect(200);

        // minimale checks
        expect(res.body).toHaveProperty('access_token');
        expect(typeof res.body.access_token).toBe('string');
        expect(res.body.access_token.split('.').length).toBe(3); // JWT vorm
        accessToken = res.body.access_token;
        console.log(`access_token: ${accessToken}`);
    });

    it('POST /assets — 401 zonder token', async () => {
        await API()
            .post('/assets')
            .send({
                type: 'equity',
                ticker: `T${uniq().slice(0,3).toUpperCase()}`,
                name: `Test zonder token ${uniq()}`,
                quote_ccy: 'USD',
                mic: 'XNYS',
                unique_symbol: `TEST-USYM-${uniq()}`,
            })
            .expect(401);
    });

    it('POST /assets — 201 met geldig JWT', async () => {
        const unique_symbol = `TEST-USYM-${uniq()}`;
        const res = await API()
            .post('/assets')
            .set('Authorization', `Bearer ${accessToken}`)
            .send({
                type: 'equity',
                ticker: `T${uniq().slice(0,3).toUpperCase()}`,
                name: `Test asset ${unique_symbol}`,
                quote_ccy: 'USD',
                mic: 'XNYS',
                unique_symbol,
            })
            .expect(201);

        expect(res.body?.data?.id).toBeDefined();
        createdId = Number(res.body.data.id);
        expect(Number.isFinite(createdId)).toBe(true);

        // sanity: GET (mag publiek)
        const getRes = await API().get(`/assets/${createdId}`).expect(200);
        expect(Number(getRes.body.data.id)).toBe(createdId);
        expect(getRes.body.data.unique_symbol).toBe(unique_symbol);
    });

    it('DELETE /assets/:id — 401 zonder token', async () => {
        await API().delete(`/assets/${createdId}`).expect(401);
    });

    it('DELETE /assets/:id — 200 met geldig JWT, daarna 404', async () => {
        await API()
            .delete(`/assets/${createdId}`)
            .set('Authorization', `Bearer ${accessToken}`)
            .expect(200);

        // 2e keer verwijderen → 404
        await API()
            .delete(`/assets/${createdId}`)
            .set('Authorization', `Bearer ${accessToken}`)
            .expect(404);

        // cleanup gemarkeerd
        createdId = undefined;
    });
});
