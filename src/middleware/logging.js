// src/middleware/logging.js
import morgan from 'morgan';

// Max lengte voor body/query in logs (voorkomt spam)
const MAX_LEN = parseInt(process.env.DEBUG_HTTP_MAXLEN || '600', 10);

function safeJson(obj) {
    try { return JSON.stringify(obj); } catch { return '{}'; }
}

function redact(obj) {
    if (!obj || typeof obj !== 'object') return obj;
    const SENSITIVE = ['password','pass','token','authorization','apikey','apiKey','secret'];
    const clone = JSON.parse(JSON.stringify(obj ?? {}));
    for (const k of Object.keys(clone)) {
        if (SENSITIVE.includes(k.toLowerCase())) clone[k] = '[REDACTED]';
    }
    return clone;
}

function limit(str) {
    if (!str) return '';
    return str.length > MAX_LEN ? `${str.slice(0, MAX_LEN)}…` : str;
}

morgan.token('qid', (req) => String(req.headers['x-request-id'] || '-'));
morgan.token('query', (req) => limit(safeJson(redact(req.query || {}))));
morgan.token('body',  (req) => limit(safeJson(redact(req.body  || {}))));

export const requestLogger =
    process.env.DEBUG_HTTP === '1'
        ? morgan(':method :url :status :response-time ms id=:qid query=:query body=:body')
        : morgan('tiny');
