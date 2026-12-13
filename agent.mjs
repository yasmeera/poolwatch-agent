#!/usr/bin/env node
/**
 * PoolWatch Agent — CLI.
 * Runs one full agent cycle (scan -> score -> decide -> report) in the terminal.
 *   npm run agent              # bundled snapshot
 *   npm run agent -- --live    # fresh GeckoTerminal + CoinGecko data
 *   npm run agent -- --json    # machine-readable watchlist JSON
 *   npm run agent -- --export watchlist.json
 * Optional keys via env: COINGECKO_DEMO_API_KEY / COINGECKO_PRO_API_KEY
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runCycle, watchlistExport, normalizeGtPool, fmt } from './public/agent-core.js';

const ROOT = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const DEMO_KEY = process.env.COINGECKO_DEMO_API_KEY || '';
const PRO_KEY = process.env.COINGECKO_PRO_API_KEY || '';
const ONCHAIN = PRO_KEY
  ? 'https://pro-api.coingecko.com/api/v3/onchain'
  : DEMO_KEY
    ? 'https://api.coingecko.com/api/v3/onchain'
    : 'https://api.geckoterminal.com/api/v2';
const CG = PRO_KEY ? 'https://pro-api.coingecko.com/api/v3' : 'https://api.coingecko.com/api/v3';

async function fetchLive() {
  const headers = { Accept: 'application/json;version=20230203' };
  if (PRO_KEY) headers['x-cg-pro-api-key'] = PRO_KEY;
  else if (DEMO_KEY) headers['x-cg-demo-api-key'] = DEMO_KEY;
  const pools = new Map();
  for (const path of ['new_pools?page=1', 'new_pools?page=2', 'trending_pools?page=1']) {
    const res = await fetch(`${ONCHAIN}/networks/solana/${path}`, { headers });
    if (!res.ok) throw new Error(`GeckoTerminal HTTP ${res.status} on ${path}`);
    const data = await res.json();
    for (const item of data.data || []) {
      const p = normalizeGtPool(item);
      if (p.address) pools.set(p.address, p);
    }
    await new Promise((r) => setTimeout(r, 1200));
  }
  let sol = null;
  try {
    const res = await fetch(`${CG}/simple/price?ids=solana&vs_currencies=usd&include_24hr_change=true`, { headers });
    if (res.ok) { const d = await res.json(); sol = { usd: d.solana.usd, usd24hChange: d.solana.usd_24h_change }; }
  } catch { /* SOL context is optional */ }
  return { pools: [...pools.values()], sol, generatedAt: new Date().toISOString(), source: 'live GeckoTerminal + CoinGecko' };
}

let data;
if (args.includes('--live')) {
  console.log('PoolWatch Agent — live cycle (GeckoTerminal + CoinGecko)…');
  try { data = await fetchLive(); }
  catch (e) {
    console.log(`Live fetch failed (${e.message}); falling back to bundled snapshot.`);
    data = JSON.parse(readFileSync(join(ROOT, 'public', 'snapshot.json'), 'utf8'));
    data.source = 'bundled snapshot (live fallback)';
  }
} else {
  data = JSON.parse(readFileSync(join(ROOT, 'public', 'snapshot.json'), 'utf8'));
  data.source = `bundled snapshot from ${data.generatedAt}`;
}

const cycle = runCycle(data.pools, {
  sourceLabel: data.source,
  onStep: (s) => console.log(`[${s.phase.toUpperCase()}] ${s.message}`),
});
if (data.sol) console.log(`[CONTEXT] SOL $${data.sol.usd} (${data.sol.usd24hChange?.toFixed(2)}% 24h) via CoinGecko API.`);

const watch = watchlistExport(cycle);
if (args.includes('--json')) {
  console.log(JSON.stringify({ ranAt: cycle.ranAt, counts: cycle.counts, watchlist: watch }, null, 1));
} else {
  console.log('\n— Decision log (top 15) —');
  for (const r of cycle.results.slice(0, 15)) {
    console.log(`${r.decision.action.padEnd(6)} ${String(r.score).padStart(5)}/100  ${r.pool.name}  liq $${fmt(r.pool.liquidityUsd)}  vol $${fmt(r.pool.volume24hUsd)}  buyers ${r.pool.uniqueBuyers24h ?? 'n/a'}  [${r.pool.venue}]`);
    console.log(`       ${r.decision.reason}`);
    if (r.flags.length) console.log(`       flags: ${r.flags.join('; ')}`);
  }
  console.log(`\nWatchlist: ${watch.length} pools (ALERT/WATCH). Heuristic score, not financial advice.`);
}
const exportIdx = args.indexOf('--export');
if (exportIdx >= 0 && args[exportIdx + 1]) {
  writeFileSync(args[exportIdx + 1], JSON.stringify({ ranAt: cycle.ranAt, counts: cycle.counts, watchlist: watch }, null, 1));
  console.log(`Watchlist exported to ${args[exportIdx + 1]}`);
}
