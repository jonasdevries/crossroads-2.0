import { createClient } from '@supabase/supabase-js';
import dotenv from "dotenv";

dotenv.config({ path: process.env.DOTENV_CONFIG_PATH || '.env.dev' }); // 👈 laad env héél vroeg

const url = process.env.SUPABASE_URL;
const anon = process.env.SUPABASE_ANON_KEY;
if (!url || !anon) throw new Error('Missing SUPABASE_URL or SUPABASE_ANON_KEY');

export const supa = createClient(url, anon, {
    auth: { persistSession: false, autoRefreshToken: false },
});
