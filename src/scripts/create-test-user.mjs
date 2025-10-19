import { createClient } from '@supabase/supabase-js';
import dotenv from "dotenv";

dotenv.config({ path: process.env.DOTENV_CONFIG_PATH || '.env.test' }); // 👈 laad env héél vroeg

const url = process.env.SUPABASE_URL || 'http://127.0.0.1:54321';
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const email = process.env.TEST_USER_EMAIL || 'tester@example.com';
const pass  = process.env.TEST_USER_PASSWORD || 'Passw0rd!';

if (!key) {
    console.error('Missing SUPABASE_SERVICE_ROLE_KEY'); process.exit(1);
}

const supa = createClient(url, key);
const { data, error } = await supa.auth.admin.createUser({ email, password: pass, email_confirm: true });
if (error) { console.error(error); process.exit(1); }
console.log('Created user:', data.user.id, data.user.email);
