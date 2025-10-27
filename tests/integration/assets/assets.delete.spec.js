// tests/integration/assets/assets.delete.spec.js

import request from "supertest";
import app from "../../../src/server.js";
import db, { closePool } from "../../../src/db/db.js";

import { login } from "../../helpers/auth.js";
import { createAssetViaApi, DEFAULT_ASSETS_BASE as BASE } from "../../helpers/assets.js";
import { cleanupTestAssets } from "../../helpers/cleanup.js";

const API = () => request(app);

describe("API /assets — DELETE", () => {
    let jwt;

    beforeAll(async () => {
        jwt = await login();
    });

    afterAll(async () => {
        await cleanupTestAssets(db); // ruim TEST-* weg
        await closePool();
    });

    it("DELETE /assets/:id — 200 en daarna 404", async () => {
        const { id } = await createAssetViaApi(app, jwt, {}, BASE);

        // eerste keer: bestaat → 200
        await API().delete(`${BASE}/${id}`).set("Authorization", `Bearer ${jwt}`).expect(200);

        // tweede keer: weg → 404
        await API().delete(`${BASE}/${id}`).set("Authorization", `Bearer ${jwt}`).expect(404);
    });

    it("DELETE /assets/:id — 400 bij ongeldige id", async () => {
        await API().delete(`${BASE}/abc`).set("Authorization", `Bearer ${jwt}`).expect(400);
    });

    it("DELETE /assets/:id — 404 wanneer asset niet bestaat", async () => {
        await API().delete(`${BASE}/99999999`).set("Authorization", `Bearer ${jwt}`).expect(404);
    });
});
