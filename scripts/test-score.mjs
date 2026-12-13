#!/usr/bin/env node
/**
 * PoolWatch scoring tests — synthetic pools with known factor outcomes.
 * Run: npm test
 */
import { scorePool, decide, runCycle } from '../public/agent-core.js';

const NOW = new Date('2026-12-14T00:00:00Z').getTime();
let failures = 0;
const check = (name, cond, detail = '') => {
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!cond) failures++;
};
const near = (a, b, eps = 0.6) => Math.abs(a - b) <= eps;

// 1. Dead pool: $50 liquidity, no volume, 0 tx, 0 buyers, 10 min old, pump-fun.
//    Liquidity factor 0 (below $100 floor), turnover 0, activity 0, buyers 0,
//    age ~log10(1.167)/log10(169)=0.03, venue 0.5 → score ≈ 0.3+5 = ~5.3.
const dead = scorePool({
  address: 'dead', name: 'DEAD / SOL', venue: 'pump-fun',
  createdAt: new Date(NOW - 10 * 60e3).toISOString(),
  liquidityUsd: 50, volume24hUsd: 0, txns24h: 0, buys24h: 0, sells24h: 0, uniqueBuyers24h: 0,
}, NOW);
check('dead pool scores near venue-only credit', near(dead.score, 5.3, 1), `score=${dead.score}`);
check('dead pool liquidity factor is 0', dead.factors[0].value === 0);
check('dead pool decision is IGNORE', decide({ liquidityUsd: 50 }, dead).action === 'IGNORE');
check('dead pool flags thin liquidity + zero volume', dead.flags.length >= 2, dead.flags.join('; '));

// 2. Healthy pool: $100k liq (full), turnover 1.0x (0.6+0.4*0.8/2.8=0.714),
//    1000 tx (full), 500 buyers (full), 7d old (full), raydium (full).
//    Score = 30 + 20*0.714 + 15 + 15 + 10 + 10 = 94.3
const healthyPool = {
  address: 'ok', name: 'OK / SOL', venue: 'raydium',
  createdAt: new Date(NOW - 7 * 24 * 3600e3).toISOString(),
  liquidityUsd: 100000, volume24hUsd: 100000, txns24h: 1000,
  buys24h: 600, sells24h: 400, uniqueBuyers24h: 500,
};
const healthy = scorePool(healthyPool, NOW);
check('healthy pool score matches hand calculation', near(healthy.score, 94.3), `score=${healthy.score}`);
check('healthy pool decision is ALERT', decide(healthyPool, healthy).action === 'ALERT');

// 3. Wash-trading pool: turnover 50x must score LOWER on turnover than 1x.
const wash = scorePool({ ...healthyPool, volume24hUsd: 5000000 }, NOW);
const turn = (s) => s.factors.find((f) => f.key === 'turnover').value;
check('wash turnover (50x) penalized vs healthy (1x)', turn(wash) < turn(healthy), `${turn(wash).toFixed(2)} < ${turn(healthy).toFixed(2)}`);
check('wash pool flagged', wash.flags.some((f) => f.includes('wash')));

// 4. Missing buyers: factor n/a, weights renormalize to 100, no crash.
const noBuyers = scorePool({ ...healthyPool, uniqueBuyers24h: null }, NOW);
const effSum = noBuyers.factors.reduce((s, f) => s + f.effectiveWeight, 0);
check('missing buyers renormalizes weights to 100', near(effSum, 100, 0.01), `sum=${effSum.toFixed(2)}`);
check('missing buyers factor marked n/a', noBuyers.factors.find((f) => f.key === 'buyers').value === null);

// 5. Full cycle ordering + counts.
const cycle = runCycle([
  { ...healthyPool, address: 'a' },
  { address: 'b', name: 'DEAD / SOL', venue: 'pump-fun', createdAt: new Date(NOW).toISOString(), liquidityUsd: 50, volume24hUsd: 0, txns24h: 0, uniqueBuyers24h: 0 },
], { now: NOW });
check('cycle sorts healthiest first', cycle.results[0].pool.address === 'a');
check('cycle counts add up', cycle.counts.ALERT + cycle.counts.WATCH + cycle.counts.IGNORE === 2);

console.log(failures ? `\n${failures} FAILURE(S)` : '\nAll scoring tests passed.');
process.exit(failures ? 1 : 0);
