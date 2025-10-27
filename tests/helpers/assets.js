// tests/helpers/assets.js
import request from "supertest";

export const DEFAULT_ASSETS_BASE = "/api/assets";
const uniq = (p = "X") => `${p}-${Math.random().toString(36).slice(2, 10)}`;

/**
 * Maakt een asset via de API.
 * @param {Express} app - jouw express app
 * @param {string} jwt - Bearer token
 * @param {object} overrides - veld-overrides voor payload
 * @param {string} base - base path (default: /api/assets)
 */
export async function createAssetViaApi(app, jwt, overrides = {}, base = DEFAULT_ASSETS_BASE) {
    const unique_symbol = overrides.unique_symbol ?? `TEST-USYM-${uniq()}`;
    const payload = {
        type: "equity",
        ticker: `T${uniq().slice(0, 3).toUpperCase()}`,
        name: `Test Asset ${unique_symbol}`,
        quote_ccy: "USD",
        mic: "XNYS",
        unique_symbol,
        ...overrides,
    };

    // zonder token → 401 (sanity)
    await request(app).post(base).send(payload).expect(401);

    // met token → 201
    const res = await request(app)
        .post(base)
        .set("Authorization", `Bearer ${jwt}`)
        .send(payload)
        .expect(201);

    return { id: Number(res.body?.data?.id), unique_symbol, payload, res };
}
