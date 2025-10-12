import request from 'supertest';
import app from '../../../src/server.js';             // je server exporteert app (zonder te listen in test)
import db, { closePool } from '../../../src/db/db.js';
import {seedCurrencies} from "../../helpers/seedCurrencies.js";
import {getEnumLabels} from "../../../src/db/enums.js";

const API = () => request(app);

// maak een unieke suffix zodat elke test isolated is
const unique = () => Math.random().toString(36).slice(2, 10);
const uniq = (p='X') => `${p}-${Math.random().toString(36).slice(2,10)}`;

describe('API /assets integration', () => {
    let createdId = null;
    let uniqueSymbol = null;
    let ticker = null;
    let mic = 'XNYS';
    let quote = 'USD';
    let allowedTypes;
    let equity = null;
    let etf = null;

    beforeAll(async () => {
        await seedCurrencies(db);
        allowedTypes = await getEnumLabels('asset_type');

        // Maak twee assets met verschillende types
        equity = await createAsset({ type: 'equity', name: `Alpha ${uniq('A')}` });
        etf    = await createAsset({ type: 'ETF',    name: `Beta  ${uniq('B')}` });

        const allowed = await getEnumLabels('asset_type');
        if (!allowed.includes('equity') || !allowed.includes('etf')) {
            throw new Error(`asset_type enum incompleet: ${JSON.stringify(allowed)}`);
        }

    });

    afterAll(async () => {
        // Extra cleanup voor het geval DELETE faalde
        if (uniqueSymbol) {
            try {
                await db.query('DELETE FROM public.assets WHERE unique_symbol = $1', [uniqueSymbol]);
            } catch {}
        }
        await closePool();
    });

    async function createAsset(overrides = {}) {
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
        if (res.status !== 201) {
            // helpt je lokaal meteen zien welke validatie faalt
            // eslint-disable-next-line no-console
            console.error('[createAsset failed]', res.status, res.body);
        }
        expect(res.status).toBe(201);

        const id = Number(res.body.data.id);
        return { id, unique_symbol, payload, res };
    }

    // ---------- POST: validaties ----------
    it('POST /assets — 400 bij ontbreken van verplichte velden (name/quote_ccy)', async () => {
        await API().post('/assets').send({ name: '', quote_ccy: '' }).expect(400);
    });

    it('POST /assets — 400 bij ongeldige quote_ccy', async () => {
        await API().post('/assets').send({
            name: 'Bad CCY', quote_ccy: 'usd', // lowercase
        }).expect(400);
    });

    it('POST /assets — 400 bij ongeldige mic en ticker patroon', async () => {
        await API().post('/assets').send({
            name: 'Bad MIC/Ticker',
            quote_ccy: 'USD',
            mic: 'XNY$',          // ongeldig teken
            ticker: 'TOO-LONG-TICKER-123', // >10
        }).expect(400);
    });

    it('POST /assets — 400 bij ongeldige type (pre-validatie tegen DB enum)', async () => {
        const res = await API().post('/assets').send({
            name: 'Bad Type', quote_ccy: 'USD', type: 'EquityX'
        }).expect(400);
        expect(res.body.allowed).toEqual(allowedTypes);
    });

    it('POST /assets — 409 bij duplicate unique_symbol (ON CONFLICT)', async () => {
        const { unique_symbol } = await createAsset();
        const res = await API().post('/assets').send({
            type: 'equity',
            name: 'Duplicate',
            quote_ccy: 'USD',
            unique_symbol,
        }).expect(409);
        expect(String(res.body.error)).toMatch(/Conflict/i);
    });

    it('POST /assets — 400 bij ontbrekend type', async () => {
        await API().post('/assets').send({
            // type weggelaten
            ticker: 'TST',
            name: 'Zonder Type',
            quote_ccy: 'USD',
            mic: 'XNYS',
            unique_symbol: `TEST-NOTYPE-${uniq()}`
        }).expect(400);
    });

    it('POST /assets — 400 bij type = null', async () => {
        await API().post('/assets').send({
            type: null,
            ticker: 'TST',
            name: 'Null Type',
            quote_ccy: 'USD',
            mic: 'XNYS',
            unique_symbol: `TEST-NULLTYPE-${uniq()}`
        }).expect(400);
    });


    // ---------- GET list: filters & paginatie ----------
    it('GET /assets — 400 bij ongeldige type filter - vindt alleen de EQUITY asset wanneer type=EQuItY en search = unique_symbol(equity)', async () => {
        const r = await API().get('/assets')
            .query({ type: 'EQuItY', search: equity.unique_symbol, limit: 100, offset: 0 })
            .expect(200);

        const ids = r.body.data.map(x => Number(x.id));
        expect(ids).toContain(equity.id);
        expect(ids).not.toContain(etf.id);
    });

    it('GET /assets — 400 bij ongeldige type filter - vindt alleen de ETF asset wanneer type=etf en search = unique_symbol(etf)', async () => {
        const r = await API().get('/assets')
            .query({ type: 'etf', search: etf.unique_symbol, limit: 100, offset: 0 })
            .expect(200);

        const ids = r.body.data.map(x => Number(x.id));
        expect(ids).toContain(etf.id);
        expect(ids).not.toContain(equity.id);
    });

    it('GET /assets — 400 bij ongeldige type filter', async () => {
        const res = await API().get('/assets').query({ type: 'NOT-A-TYPE' }).expect(400);
        expect(res.body.allowed).toEqual(allowedTypes);
    });

    it('GET /assets — paginatie (limit/offset)', async () => {
        // maak een stel assets
        const created = await Promise.all([
            createAsset(), createAsset(), createAsset(), createAsset()
        ]);
        const symbols = created.map(c => c.unique_symbol);

        // haal alles met search op en paginate
        const all = await API().get('/assets').query({ search: 'TEST-USYM-' }).expect(200);
        const total = all.body.data.length;

        const page1 = await API().get('/assets').query({ search: 'TEST-USYM-', limit: 2, offset: 0 }).expect(200);
        const page2 = await API().get('/assets').query({ search: 'TEST-USYM-', limit: 2, offset: 2 }).expect(200);

        expect(page1.body.data.length).toBeLessThanOrEqual(2);
        expect(page2.body.data.length).toBeLessThanOrEqual(2);
        expect(page1.body.data.length + page2.body.data.length).toBeLessThanOrEqual(total);

        // symbols die ergens moeten voorkomen
        const seen = [...page1.body.data, ...page2.body.data].map(r => r.unique_symbol);
        expect(seen.some(s => symbols.includes(s))).toBe(true);
    });

    // ---------- GET detail & DELETE ----------
    it('GET /assets/:id — 400 bij ongeldige id', async () => {
        await API().get('/assets/abc').expect(400);
    });

    it('GET /assets/:id — 404 als niet bestaat', async () => {
        await API().get('/assets/99999999').expect(404);
    });

    it('DELETE /assets/:id — 200 bij bestaan en 404 bij tweede call', async () => {
        const { id } = await createAsset();
        await API().delete(`/assets/${id}`).expect(200);
        await API().delete(`/assets/${id}`).expect(404);
    });

    it('POST /assets — maakt asset aan (201) en retourneert id', async () => {
        uniqueSymbol = `TEST-USYM-${unique()}`;  // uniek
        ticker = `T${unique().slice(0, 3).toUpperCase()}`;

        const payload = {
            type: 'equity',
            ticker,
            name: `Test Asset ${uniqueSymbol}`,
            quote_ccy: quote,
            mic,
            unique_symbol: uniqueSymbol,
        };

        const res = await API()
            .post('/assets')
            .set('Content-Type', 'application/json')
            .send(payload)
            .expect(201);

        expect(res.body?.ok).toBe(true);
        expect(res.body?.data?.id).toBeGreaterThan(0);
        expect(res.headers.location).toMatch(/^\/assets\/\d+$/);

        createdId = res.body.data.id;

        // sanity: check DB direct
        const { rows } = await db.query(
            'select id, type, ticker, name, quote_ccy, mic, unique_symbol from public.assets where id=$1',
            [createdId]
        );
        expect(rows).toHaveLength(1);
        expect(rows[0].unique_symbol).toBe(uniqueSymbol);
        expect(rows[0].type).toBe('equity');
    });

    it('GET /assets/:id — haalt net aangemaakte asset op (200)', async () => {
        const res = await API().get(`/assets/${createdId}`).expect(200);
        createdId = Number(res.body.data.id);
        expect(Number.isFinite(createdId)).toBe(true);
        expect(res.body?.data?.unique_symbol).toBe(uniqueSymbol);
        expect(Array.isArray(res.body?.data?.listings)).toBe(true);
    });

    it('GET /assets — lijst met search en filter (200)', async () => {
        // search op unique_symbol zou moeten terugkomen
        const res = await API()
            .get('/assets')
            .query({ search: uniqueSymbol, type: 'equity', limit: 10, offset: 0 })
            .expect(200);

        expect(Array.isArray(res.body?.data)).toBe(true);
        const items = res.body.data.map(r => ({ ...r, id: Number(r.id) }));
        const found = items.find(r => r.id === createdId);
        expect(found).toBeTruthy();
        expect(found.ticker).toBe(ticker);
    });

    it('POST /assets — duplicate unique_symbol → 409', async () => {
        const res = await API()
            .post('/assets')
            .send({
                type: 'equity',
                ticker: `DUP${unique().slice(0, 3).toUpperCase()}`,
                name: 'Dupe',
                quote_ccy: quote,
                mic,
                unique_symbol: uniqueSymbol, // zelfde als eerder
            })
            .expect(409);

        expect(String(res.body?.error || '')).toMatch(/Conflict/i);
    });

    it('POST /assets — invalid type (case + onbekend) → 400 met allowed', async () => {
        const res = await API()
            .post('/assets')
            .send({
                type: 'EQuiTyX',          // bestaat niet
                ticker: `B${unique().slice(0, 3).toUpperCase()}`,
                name: 'Bad Type Asset',
                quote_ccy: quote,
                mic,
                unique_symbol: `TEST-BADTYPE-${unique()}`,
            })
            .expect(400);

        expect(res.body?.error).toMatch(/asset type/i);
        expect(res.body?.allowed).toEqual(allowedTypes);
    });

    it('DELETE /assets/:id — verwijdert asset (200) en daarna 404', async () => {
        // Arrange: maak eerst een asset aan voor deze test
        const { id } = await createAsset();          // garandeert geldig id

        // Act & Assert
        await API().delete(`/assets/${id}`).expect(200);
        await API().delete(`/assets/${id}`).expect(404);
    });


    it('GET /assets/:id — ongeldige id → 400', async () => {
        const res = await API().get('/assets/abc').expect(400);
        expect(String(res.body?.error || '')).toMatch(/ongeldige asset id/i);
    });
});
