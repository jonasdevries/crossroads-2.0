// src/db/enums.js
import { query } from './db.js';

const cache = new Map();
const TTL_MS = 5 * 60 * 1000; // 5 min (pas aan naar wens)

export async function getEnumLabels(enumType) {
    const hit = cache.get(enumType);
    const now = Date.now();
    if (hit && now - hit.t0 < TTL_MS) return hit.values;

    const { rows } = await query(
        `select e.enumlabel
       from pg_type t
       join pg_enum e on e.enumtypid = t.oid
      where t.typname = $1
      order by e.enumsortorder`,
        [enumType]
    );

    const values = rows.map(r => r.enumlabel); // bv. ['equity','etf',...]
    cache.set(enumType, { values, t0: now });
    return values;
}
