// scripts/check-token.mjs
import { jwtVerify } from 'jose';
import dotenv from 'dotenv';

dotenv.config({ path: process.env.DOTENV_CONFIG_PATH || '.env.test' }); // 👈 laad env héél vroeg

const token = process.argv[2];
const secret = new TextEncoder().encode(process.env.SUPABASE_JWT_SECRET);

const { payload } = await jwtVerify(token, secret, { algorithms: ['HS256'], audience: 'authenticated' });
console.log(payload);
