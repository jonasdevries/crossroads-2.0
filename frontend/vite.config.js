import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, process.cwd(), '')
    const apiTarget = env.VITE_API_TARGET || 'http://localhost:3000'

    return {
        plugins: [react(), tailwindcss()],
        server: {
            proxy: {
                // Target is your backend API
                '/api': {
                    target: 'http://localhost:3000',
                    changeOrigin: false,
                    rewrite: (path) => path.replace(/^\/api/, ''),

                    configure: (proxy, options) => {
                        proxy.on('error', (err, _req, _res) => {
                            console.log('error', err);
                        });
                        proxy.on('proxyReq', (proxyReq, req, _res) => {
                            console.log('Request sent to target:', req.method, req.url);
                        });
                        proxy.on('proxyRes', (proxyRes, req, _res) => {
                            console.log('Response received from target:', proxyRes.statusCode, req.url);
                        });
                    }
                }
            }
        }
    }
});
