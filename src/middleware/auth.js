import { createRemoteJWKSet, jwtVerify } from 'jose';
import dotenv from "dotenv";

import { createClient } from '@supabase/supabase-js';
// TODO: TS?: import type { Request, Response, NextFunction } from 'express';

let jwks = null;

dotenv.config({ path: process.env.DOTENV_CONFIG_PATH || '.env.dev' }); // 👈 laad env héél vroeg

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY, {
    auth: { persistSession: false },
});


async function verifyJwt(token) {
    const aud = process.env.SUPABASE_JWT_AUD || 'authenticated';

    // Lokaal: HS256 via SUPABASE_JWT_SECRET
    if (process.env.SUPABASE_JWT_SECRET) {
        const secret = new TextEncoder().encode(process.env.SUPABASE_JWT_SECRET);
        const { payload } = await jwtVerify(token, secret, {
            algorithms: ['HS256'],
            audience: aud,
        });
        return payload; // bevat sub (user-id), email, role, ...
    }


    // Cloud: RS256 via JWKS
    const projectId = process.env.SUPABASE_PROJECT_ID;
    if (!projectId) throw new Error('SUPABASE_PROJECT_ID missing for JWKS mode');
    if (!jwks) {
        jwks = createRemoteJWKSet(
            new URL(`https://${projectId}.supabase.co/auth/v1/.well-known/jwks.json`)
        );
    }
    const { payload } = await jwtVerify(token, jwks, {
        algorithms: ['RS256'],
        audience: aud,
    });
    return payload;
}

export function previousRequireAuth() {
    return async (req, res, next) => {
        try {
            const h = req.headers.authorization || '';
            const token = h.startsWith('Bearer ') ? h.slice(7) : null;
            if (!token) return res.status(401).json({ error: 'unauthorized' });
            req.user = await verifyJwt(token);
            next();
        } catch {
            return res.status(401).json({ error: 'unauthorized' });
        }
    };
}

export async function requireAuth(req, res, next) {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : undefined;
    if (!token) return res.status(401).json({ error: 'Missing Authorization header' });

    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data?.user) return res.status(401).json({ error: 'Invalid or expired token' });

    // @ts-expect-error - voeg custom type toe indien gewenst
    req.user = data.user;
    next();
}

