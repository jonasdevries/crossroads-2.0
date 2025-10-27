import express from 'express';
import dotenv from 'dotenv';

import authRoutes from "./routes/auth.js";
import assetsRoutes from "./routes/assets.js";
import txRoutes from "./routes/transactions.js";
import fxRoutes from "./routes/fx.js";
import portfolioRoutes from "./routes/portfolio.js";
import { notFound, errorHandler } from './middleware/errors.js';
import {requestLogger} from "./middleware/logging.js";
import db from "./db/db.js";
import {requireAuth} from "./middleware/auth.js";

// import helmet from 'helmet';    // optional // import compression from 'compression'; // optional
dotenv.config({ path: process.env.DOTENV_CONFIG_PATH || '.env.dev' }); // 👈 laad env héél vroeg

const app = express();
app.use(express.json());   // 👈 body-parser eerst
app.use(requestLogger);    // 👈 dan morgan
// app.use(helmet()); // app.use(compression());

//
// 🧠 Init-DB check
//
(async () => {
    try {
        const result = await db.query("SELECT NOW()");
        if (process.env.NODE_ENV !== "test") {
            console.log(`✅ DB connected, server time:`, result.rows[0].now);
        }
    } catch (err) {
        console.error("❌ Failed initial DB connection:", err.message);
    }
})();

//
// 🩺 Health check
//
app.get("/api/health", async (req, res) => {
    try {
        const result = await db.query("SELECT NOW()");
        res.json({ status: "ok", time: result.rows[0].now });
    } catch (err) {
        console.error("❌ Database connection error:", err);
        res.status(500).json({ status: "error", details: err.message });
    }
});

app.get('/api/secure/profile', requireAuth, (req, res) => {
    // @ts-expect-error
    const user = req.user;
    res.json({ ok: true, user });
});

// todo:cleanup auth app.use('/api/auth', authRoutes);
app.use('/api/assets', assetsRoutes);
app.use('/api/transactions', txRoutes);
app.use('/fx', fxRoutes);
app.use('/portfolio', portfolioRoutes);

app.use(notFound);
app.use(errorHandler);

// 404
app.use((req, res) => {
    res.status(404).json({ error: { code: 'not_found', message: 'Route not found' } });
});

// error handler
app.use((err, req, res, next) => {
    const status = err.status || 500;
    const payload = err.payload || { error: { code: 'internal', message: 'Internal error' } };
    if (isDev) payload.debug = { message: err.message, stack: err.stack };
    res.status(status).json(payload);
});

const port = process.env.PORT || 3000;

if (process.env.NODE_ENV !== 'test') {
    const server = app.listen(port, () => console.log(`API listening on :${port}`));

    const stop = async () => {
        try { await shutdown(); } finally {
            server.close(() => process.exit(0));
        }
    };
    process.on('SIGINT', stop);
    process.on('SIGTERM', stop);
}

// For tests
export async function shutdown() {
    try { await closeDb(); } catch {}
}

export default app;
