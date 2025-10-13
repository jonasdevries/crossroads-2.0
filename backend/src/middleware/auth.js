import { createRemoteJWKSet, jwtVerify } from 'jose';
import dotenv from "dotenv";

let jwks = null;

dotenv.config({ path: process.env.DOTENV_CONFIG_PATH || '.env.dev' }); // 👈 laad env héél vroeg

async function verifyJwt(token) {
    const aud = process.env.SUPABASE_JWT_AUD || 'authenticated';

    // Lokaal: HS256 via SUPABASE_JWT_SECRET
    if (process.env.SUPABASE_JWT_SECRET) {
        const secret = new TextEncoder().encode(process.env.SUPABASE_JWT_SECRET);
        const { payload } = await jwtVerify(token, secret, {
            algorithms: ['HS256'],
            audience: aud,
        });
        console.log(`payload: ${JSON.stringify(payload)}`);
        return payload; // bevat sub (user-id), email, role, ...
    }


    // Cloud: RS256 via JWKS
    const projectId = process.env.SUPABASE_PROJECT_ID;
    if (!projectId) throw new Error('SUPABASE_PROJECT_ID missing for JWKS mode');
    if (!jwks) {
        jwks = createRemoteJWKSet(
            new URL(`https://${projectId}.supabase.co/auth/v1/.well-known/jwks.json`)
        );
        console.log(`jwks: ${jwks}`);
    }
    const { payload } = await jwtVerify(token, jwks, {
        algorithms: ['RS256'],
        audience: aud,
    });
    console.log(`payload: ${payload}`);
    return payload;
}

export function requireAuth() {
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
