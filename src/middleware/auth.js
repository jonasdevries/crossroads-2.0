import dotenv from "dotenv";
import { createClient } from '@supabase/supabase-js';
dotenv.config({ path: process.env.DOTENV_CONFIG_PATH || '.env.dev' }); // 👈 laad env héél vroeg

const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY, {
    auth: { persistSession: false },
});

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

