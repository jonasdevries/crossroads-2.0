// tests/helpers/auth.js
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_ANON_KEY,
    { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } }
);

let _cachedToken = null;

/** Haal een access token op via Supabase; cache voor snelheid. */
export async function login() {
    if (_cachedToken) return _cachedToken;

    const email = process.env.TEST_USER_EMAIL;
    const password = process.env.TEST_USER_PASSWORD;
    if (!email || !password) throw new Error("TEST_USER_EMAIL/TEST_USER_PASSWORD ontbreken in .env.test");

    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error || !data?.session) throw new Error((error && error.message) || "Login mislukt (geen session)");

    _cachedToken = data.session.access_token;
    return _cachedToken;
}
