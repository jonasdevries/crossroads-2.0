import express from 'express';
import { supa } from '../auth/supabase.js';

const router = express.Router();

/**
 * POST /auth/login
 * body: { email, password }
 * return: { access_token, refresh_token, user }
 */
router.post('/login', async (req, res) => {
    const email = String(req.body?.email || '').trim();
    const password = String(req.body?.password || '');

    console.log(email, password);

    if (!email || !password) {
        return res.status(400).json({ error: 'email and password are required' });
    }

    try {
        const { data, error } = await supa.auth.signInWithPassword({ email, password });
        console.log(data);
        if (error) {
            console.log(error);
            // Uniforme fout (niet prijsgeven of email bestaat)
            return res.status(401).json({ error: 'invalid_credentials' });
        }
        // data: { session, user }
        const { session, user } = data;
        if (!session?.access_token) {
            console.log(session);
            return res.status(500).json({ error: 'no_token' });
        }

        return res.json({
            access_token: session.access_token,
            refresh_token: session.refresh_token,
            user: { id: user.id, email: user.email },
        });
    } catch (e) {
        return res.status(500).json({ error: 'auth_error' });
    }
});

export default router;
