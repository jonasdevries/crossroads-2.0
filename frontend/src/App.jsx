import React, { useEffect, useMemo, useState } from "react";

// 👉 Single-file starter UI for Crossroads API (JSX versie)
// - Plak dit bestand tijdelijk in src/App.jsx van je Vite + React project
// - Tailwind aanbevolen (maar niet verplicht) — klasse-namen zijn aanwezig
// - Doel: snelle smoke-test van je API en JWT-flows

// 💡 Verwachte endpoints (pas aan indien nodig):
//   GET /portfolio/summary
//   GET /assets
//   GET /auth/me  (optioneel, om JWT te checken)

// 🔐 JWT-strategie: we lezen je token uit localStorage (key: CR_JWT)
//   of uit de invoervelden hieronder. Je kunt ook Supabase gebruiken; dit is enkel een simpele fetch-wrapper.

// 🧰 Helpers
async function apiFetch(path, opts = {}) {
    const base = localStorage.getItem("CR_API_URL") || (import.meta.env && import.meta.env.VITE_API_URL) || "http://localhost:3000";
    const jwt = localStorage.getItem("CR_JWT") || "";
    const headers = {
        "Content-Type": "application/json",
        ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}),
        ...(opts.headers || {}),
    };
    const res = await fetch(`${base}${path}`, { ...opts, headers });
    if (!res.ok) {
        const text = await res.text();
        throw new Error(`${res.status} ${res.statusText}: ${text}`);
    }
    const ct = res.headers.get("content-type") || "";
    return ct.includes("application/json") ? res.json() : res.text();
}

function Label({ children }) {
    return <label className="text-sm font-medium text-gray-700">{children}</label>;
}

function Field({ children }) {
    return <div className="flex flex-col gap-1 mb-3">{children}</div>;
}

function Card({ title, children, footer }) {
    return (
        <div className="rounded-2xl shadow-sm border border-gray-200 bg-white overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-100 font-semibold">{title}</div>
            <div className="p-4">{children}</div>
            {footer ? <div className="px-4 py-2 bg-gray-50 border-t border-gray-100 text-sm">{footer}</div> : null}
        </div>
    );
}

export default function App() {
    const [apiUrl, setApiUrl] = useState(() => localStorage.getItem("CR_API_URL") || (import.meta.env && import.meta.env.VITE_API_URL) || "http://localhost:3000");
    const [jwt, setJwt] = useState(() => localStorage.getItem("CR_JWT") || "");

    const [me, setMe] = useState(null);
    const [summary, setSummary] = useState(null);
    const [assets, setAssets] = useState([]);
    const [loading, setLoading] = useState(false);
    const [err, setErr] = useState(null);

    useEffect(() => {
        localStorage.setItem("CR_API_URL", apiUrl);
    }, [apiUrl]);

    useEffect(() => {
        if (jwt) localStorage.setItem("CR_JWT", jwt);
    }, [jwt]);

    const connected = useMemo(() => Boolean(apiUrl), [apiUrl]);

    async function handleProbe() {
        setErr(null);
        setLoading(true);
        try {
            // Optionele self-check
            try {
                const m = await apiFetch("/auth/me");
                setMe(m);
            } catch (_) {
                setMe(null); // endpoint optioneel — negeren bij 404
            }

            // const s = await apiFetch("/api/portfolio/summary");
            // setSummary(s);

            const a = await apiFetch("/api/assets");
            setAssets(Array.isArray(a) ? a : (a && a.items) || []);
        } catch (e) {
            setErr(e.message);
        } finally {
            setLoading(false);
        }
    }

    return (
        <div className="min-h-screen bg-gray-50 text-gray-900">
            <header className="sticky top-0 z-10 bg-white/90 backdrop-blur border-b border-gray-200">
                <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between">
                    <h1 className="text-xl font-bold tracking-tight">Crossroads · Vite Frontend</h1>
                    <div className="text-xs text-gray-500">ENV: VITE_API_URL = {(import.meta.env && import.meta.env.VITE_API_URL) || "(leeg)"}</div>
                </div>
            </header>

            <main className="max-w-6xl mx-auto p-4 grid gap-4">
                <Card title="Connectie instellingen" footer={
                    <div className="flex gap-2">
                        <button onClick={handleProbe} className="px-3 py-1.5 rounded-xl border border-gray-300 hover:bg-gray-100 disabled:opacity-50">
                            {loading ? "Bezig…" : "Probeer verbinding"}
                        </button>
                        <button onClick={() => { localStorage.removeItem("CR_JWT"); setJwt(""); }} className="px-3 py-1.5 rounded-xl border border-gray-300 hover:bg-gray-100">
                            JWT wissen
                        </button>
                    </div>
                }>
                    <div className="grid md:grid-cols-2 gap-6">
                        <div>
                            <Field>
                                <Label>API URL</Label>
                                <input
                                    value={apiUrl}
                                    onChange={(e) => setApiUrl(e.target.value)}
                                    placeholder="http://localhost:3000"
                                    className="w-full rounded-xl border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                />
                                <p className="text-xs text-gray-500">Wordt ook in lokale storage bewaard als CR_API_URL.</p>
                            </Field>
                        </div>
                        <div>
                            <Field>
                                <Label>JWT (Bearer)</Label>
                                <input
                                    value={jwt}
                                    onChange={(e) => setJwt(e.target.value)}
                                    placeholder="plak hier je access token"
                                    className="w-full rounded-xl border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                />
                                <p className="text-xs text-gray-500">Bewaard als CR_JWT. Laat leeg voor publieke endpoints.</p>
                            </Field>
                        </div>
                    </div>
                    <div className="text-xs text-gray-500">Tip: zet VITE_API_URL in .env.local, bv. <code>VITE_API_URL=http://localhost:3000</code></div>
                </Card>

                <div className="grid md:grid-cols-2 gap-4">
                    <Card title="/auth/me (optioneel)">
                        {me ? (
                            <pre className="text-xs bg-gray-50 rounded-lg p-3 overflow-auto">{JSON.stringify(me, null, 2)}</pre>
                        ) : (
                            <p className="text-sm text-gray-500">Geen data (endpoint niet gevonden of geen JWT).</p>
                        )}
                    </Card>

                    <Card title="/portfolio/summary">
                        {summary ? (
                            <pre className="text-xs bg-gray-50 rounded-lg p-3 overflow-auto">{JSON.stringify(summary, null, 2)}</pre>
                        ) : (
                            <p className="text-sm text-gray-500">Nog niet geladen.</p>
                        )}
                    </Card>
                </div>

                <Card title="/assets">
                    {assets && assets.length ? (
                        <div className="overflow-x-auto">
                            <table className="min-w-full text-sm">
                                <thead>
                                <tr className="border-b bg-gray-50">
                                    <th className="text-left p-2">#</th>
                                    <th className="text-left p-2">Ticker</th>
                                    <th className="text-left p-2">Naam</th>
                                    <th className="text-left p-2">Type</th>
                                    <th className="text-left p-2">MIC</th>
                                </tr>
                                </thead>
                                <tbody>
                                {assets.map((a, i) => (
                                    <tr key={a.id ?? i} className="border-b hover:bg-gray-50">
                                        <td className="p-2 text-gray-500">{i + 1}</td>
                                        <td className="p-2 font-mono">{a.ticker}</td>
                                        <td className="p-2">{a.name}</td>
                                        <td className="p-2">{a.type}</td>
                                        <td className="p-2">{a.mic}</td>
                                    </tr>
                                ))}
                                </tbody>
                            </table>
                        </div>
                    ) : (
                        <p className="text-sm text-gray-500">Geen assets geladen.</p>
                    )}
                </Card>

                {err ? (
                    <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">{err}</div>
                ) : null}
            </main>

            <footer className="py-6 text-center text-xs text-gray-500">© {new Date().getFullYear()} Crossroads</footer>
        </div>
    );
}
