const isDev = process.env.NODE_ENV === 'dev';

export function notFound(_req, res, _next) {
    res.status(404).json({ ok: false, error: 'not_found' });
}

export function errorHandler(err, _req, res, _next) {
    // Log altijd server-side
    console.error('[api:error]', {
        message: err?.message,
        code: err?.code,
        detail: err?.detail,
        hint: err?.hint,
        stack: err?.stack,
    });

    // Bekende PG/conflict/domein fouten → nette status
    if (err?.code === '23505') {
        return res.status(409).json({ ok: false, error: 'conflict', message: err.message });
    }
    if (err?.code === '23503') {
        return res.status(422).json({ ok: false, error: 'fk_violation', message: err.message, detail: err.detail });
    }
    if (err?.code === '22P02') {
        return res.status(400).json({ ok: false, error: 'invalid_text_representation', message: err.message });
    }

    // In development: geef meer context terug
    if (isDev) {
        return res.status(500).json({
            ok: false,
            error: 'internal',
            message: err?.message || 'Unexpected error',
            code: err?.code,
            detail: err?.detail,
            hint: err?.hint,
        });
    }

    // In productie: sobere fout
    res.status(500).json({ ok: false, error: 'internal', message: 'Unexpected error' });
}
