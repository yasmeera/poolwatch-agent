#!/usr/bin/env node
/**
 * PoolWatch Agent — snapshot pipeline.
 * Sources (CoinGecko data is core):
 *  - GeckoTerminal public API (CoinGecko's onchain DEX product): newest Solana pools
 *  - CoinGecko public API: SOL price context
 * Optional keys via env: COINGECKO_DEMO_API_KEY / COINGECKO_PRO_API_KEY
 * (when set, onchain calls go through CoinGecko API /onchain endpoints).
 * Writes public/snapshot.json + data/snapshot.json used as offline fallback.
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeGtPool } from '../public/agent-core.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DEMO_KEY = process.env.COINGECKO_DEMO_API_KEY || '';
const PRO_KEY = process.env.COINGECKO_PRO_API_KEY || '';
const ONCHAIN = PRO_KEY
  ? 'https://pro-api.coingecko.com/api/v3/onchain'
  : DEMO_KEY
    ? 'https://api.coingecko.com/api/v3/onchain'
    : 'https://api.geckoterminal.com/api/v2';
const CG = PRO_KEY ? 'https://pro-api.coingecko.com/api/v3' : 'https://api.coingecko.com/api/v3';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let calls = 0;
async function getJSON(url, tries = 3) {
  const headers = { Accept: 'application/json;version=20230203' };
  if (PRO_KEY) headers['x-cg-pro-api-key'] = PRO_KEY;
  else if (DEMO_KEY) headers['x-cg-demo-api-key'] = DEMO_KEY;
  for (let i = 0; i < tries; i++) {
    calls++;
    try {
      const res = await fetch(url, { headers });
      if (res.status === 429) { const w = 15000 * (i + 1); console.log(`  429 rate-limit, waiting ${w / 1000}s`); await sleep(w); continue; }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (e) {
      if (i === tries - 1) { console.log(`  FAILED ${url} (${e.message})`); return null; }
      await sleep(2000);
    }
  }
  return null;
}

const poolsByAddr = new Map();
for (let page = 1; page <= 3; page++) {
  console.log(`new_pools page ${page}…`);
  const data = await getJSON(`${ONCHAIN}/networks/solana/new_pools?page=${page}`);
  for (const item of data?.data || []) {
    const p = normalizeGtPool(item);
    if (p.address) poolsByAddr.set(p.address, p);
  }
  await sleep(1500);
}
console.log('trending_pools…');
const trending = await getJSON(`${ONCHAIN}/networks/solana/trending_pools?page=1`);
for (const item of trending?.data || []) {
  const p = normalizeGtPool(item);
  if (p.address && !poolsByAddr.has(p.address)) poolsByAddr.set(p.address, p);
}
await sleep(1500);
console.log('SOL price (CoinGecko)…');
const solData = await getJSON(`${CG}/simple/price?ids=solana&vs_currencies=usd&include_24hr_change=true&include_market_cap=true`);

const snapshot = {
  generatedAt: new Date().toISOString(),
  source: 'GeckoTerminal API (CoinGecko onchain) + CoinGecko API',
  keyMode: PRO_KEY ? 'pro' : DEMO_KEY ? 'demo' : 'keyless-public',
  apiCalls: calls,
  sol: solData?.solana
    ? { usd: solData.solana.usd, usd24hChange: solData.solana.usd_24h_change, usdMarketCap: solData.solana.usd_market_cap }
    : null,
  pools: [...poolsByAddr.values()],
};
mkdirSync(join(ROOT, 'public'), { recursive: true });
mkdirSync(join(ROOT, 'data'), { recursive: true });
const text = JSON.stringify(snapshot, null, 1);
writeFileSync(join(ROOT, 'public', 'snapshot.json'), text);
writeFileSync(join(ROOT, 'data', 'snapshot.json'), text);
console.log(`Wrote snapshot: ${snapshot.pools.length} pools, SOL $${snapshot.sol?.usd ?? '?'}, ${calls} API calls.`);
