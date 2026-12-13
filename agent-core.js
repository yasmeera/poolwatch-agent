/**
 * PoolWatch Agent — shared agent core.
 * Used identically by the web console (browser) and the Node CLI (agent.mjs),
 * so the agent a judge sees in the UI is the same agent that runs in a terminal.
 *
 * The agent loop: scan -> score -> decide -> report.
 * Scoring is a transparent heuristic (not financial advice, not a black box):
 * every factor, its weight, its raw input and its contribution are exposed.
 */

export const VENUE_TRUST = {
  // Established Solana venues get full venue credit; brand-new launchpad
  // venues get partial credit because most pools there die within a day.
  raydium: 1.0, orca: 1.0, meteora: 0.9, 'meteora-damm-v2': 0.9,
  pumpswap: 0.75, 'raydium-clmm': 0.95, 'raydium-cpmm': 0.9,
  'meteora-dbc': 0.55, 'raydium-launchlab': 0.6, 'pump-fun': 0.5, pumpfun: 0.5,
  moonshot: 0.4, 'bags-fm': 0.45, unknown: 0.5,
};

const clamp01 = (x) => Math.max(0, Math.min(1, x));
// Log scale between floor (score 0) and ceiling (score 1).
const logScale = (v, floor, ceil) =>
  v <= floor ? 0 : clamp01((Math.log10(v) - Math.log10(floor)) / (Math.log10(ceil) - Math.log10(floor)));

export function ageHours(pool, now = Date.now()) {
  if (!pool.createdAt) return null;
  return Math.max(0, (now - new Date(pool.createdAt).getTime()) / 3.6e6);
}

/**
 * Score one normalized pool.
 * pool: { address, name, venue, createdAt, liquidityUsd, volume24hUsd,
 *         txns24h, buys24h, sells24h, uniqueBuyers24h, fdvUsd, priceChange24h }
 * Returns { score (0-100 health), factors: [{key,label,weight,raw,value,points,note}],
 *           flags: [string] }
 * Missing inputs are marked n/a and weights renormalize over present factors.
 */
export function scorePool(pool, now = Date.now()) {
  const liq = pool.liquidityUsd ?? 0;
  const vol = pool.volume24hUsd ?? 0;
  const turnover = liq > 0 ? vol / liq : 0;
  const age = ageHours(pool, now);
  const buyers = pool.uniqueBuyers24h;
  const venueKey = (pool.venue || 'unknown').toLowerCase();
  const venueTrust = VENUE_TRUST[venueKey] ?? 0.5;

  const factors = [
    {
      key: 'liquidity', label: 'Liquidity reserve', weight: 30,
      raw: liq, rawLabel: `$${fmt(liq)}`,
      value: logScale(liq, 100, 100000),
      note: 'Log scale: $100 → 0, $100k → full. Thin pools trap exits.',
    },
    {
      key: 'turnover', label: 'Volume / liquidity (24h)', weight: 20,
      raw: turnover, rawLabel: `${turnover.toFixed(2)}×`,
      // Sweet spot: real trading (0.2x-3x). Zero volume = dead; >10x on a
      // thin pool usually means wash/churn, so credit decays after 3x.
      value: turnover <= 0 ? 0
        : turnover < 0.2 ? (turnover / 0.2) * 0.6
        : turnover <= 3 ? 0.6 + 0.4 * ((turnover - 0.2) / 2.8)
        : Math.max(0.3, 1 - (Math.log10(turnover / 3)) * 0.5),
      note: 'Rewards genuine trading; decays when churn dwarfs the reserve.',
    },
    {
      key: 'activity', label: 'Transactions (24h)', weight: 15,
      raw: pool.txns24h ?? 0, rawLabel: `${pool.txns24h ?? 0}`,
      value: logScale(pool.txns24h ?? 0, 1, 1000),
      note: 'Log scale: 1 tx → 0, 1,000 tx → full.',
    },
    buyers == null
      ? { key: 'buyers', label: 'Unique buyers (24h)', weight: 15, raw: null, rawLabel: 'n/a', value: null, note: 'Not reported by the API for this pool; weight redistributed.' }
      : {
          key: 'buyers', label: 'Unique buyers (24h)', weight: 15,
          raw: buyers, rawLabel: `${buyers}`,
          value: logScale(buyers, 1, 500),
          note: 'Log scale: 1 buyer → 0, 500 buyers → full. Breadth beats one whale.',
        },
    {
      key: 'age', label: 'Pool age', weight: 10,
      raw: age, rawLabel: age == null ? 'n/a' : age < 1 ? `${Math.round(age * 60)}m` : `${age.toFixed(1)}h`,
      // New pools are unproven; surviving the first day earns credit,
      // but very old "new pool" entries are usually stale, capped at 7d.
      value: age == null ? null : clamp01(Math.log10(1 + age) / Math.log10(1 + 168)),
      note: 'Survival credit grows with age, capped at 7 days.',
    },
    {
      key: 'venue', label: 'Venue', weight: 10,
      raw: venueKey, rawLabel: pool.venue || 'unknown',
      value: venueTrust,
      note: 'Established DEX venues earn more credit than fresh launchpads.',
    },
  ];

  const present = factors.filter((f) => f.value != null);
  const totalWeight = present.reduce((s, f) => s + f.weight, 0);
  for (const f of factors) {
    f.effectiveWeight = f.value == null ? 0 : (f.weight / totalWeight) * 100;
    f.points = f.value == null ? 0 : f.value * f.effectiveWeight;
  }
  const score = Math.round(present.reduce((s, f) => s + f.points, 0) * 10) / 10;

  const flags = [];
  if (liq < 1000) flags.push(`liquidity only $${fmt(liq)} — exit may be impossible`);
  if (vol === 0) flags.push('zero 24h volume');
  if (turnover > 10) flags.push(`turnover ${turnover.toFixed(1)}× reserve — possible wash trading`);
  if ((pool.txns24h ?? 0) < 10) flags.push(`only ${pool.txns24h ?? 0} transactions in 24h`);
  if (buyers != null && buyers < 5) flags.push(`only ${buyers} unique buyers`);
  if (pool.buys24h != null && pool.sells24h != null && pool.sells24h > pool.buys24h * 2 && pool.sells24h > 20)
    flags.push(`sells (${pool.sells24h}) more than double buys (${pool.buys24h})`);
  if (age != null && age < 1) flags.push('pool is under 1 hour old — completely unproven');

  return { score, factors, flags };
}

export function decide(pool, scored) {
  const { score } = scored;
  const liq = pool.liquidityUsd ?? 0;
  const buyers = pool.uniqueBuyers24h;
  if (score >= 75 && liq >= 10000 && (buyers == null || buyers >= 25)) {
    return {
      action: 'ALERT',
      reason: `Health ${score}/100 with $${fmt(liq)} liquidity${buyers != null ? ` and ${buyers} unique buyers` : ''} — comparatively healthy for a new pool; worth a human look now.`,
    };
  }
  if (score >= 40) {
    return {
      action: 'WATCH',
      reason: `Health ${score}/100, $${fmt(liq)} liquidity — alive but unproven; keep on the watchlist and re-scan.`,
    };
  }
  return {
    action: 'IGNORE',
    reason: `Health ${score}/100, $${fmt(liq)} liquidity — too thin or inactive to spend attention on.`,
  };
}

/** Evidence brief for one pool: what was found, proof, and honest unknowns. */
export function brief(pool, scored, decision, now = Date.now()) {
  const age = ageHours(pool, now);
  const evidence = [
    `Liquidity reserve $${fmt(pool.liquidityUsd ?? 0)}; 24h volume $${fmt(pool.volume24hUsd ?? 0)} (${pool.liquidityUsd > 0 ? ((pool.volume24hUsd ?? 0) / pool.liquidityUsd).toFixed(2) : '0'}× reserve).`,
    `${pool.txns24h ?? 0} transactions in 24h (${pool.buys24h ?? '?'} buys / ${pool.sells24h ?? '?'} sells)${pool.uniqueBuyers24h != null ? ` from ${pool.uniqueBuyers24h} unique buyers` : ''}.`,
    `Venue ${pool.venue || 'unknown'}; pool age ${age == null ? 'unknown' : age < 1 ? `${Math.round(age * 60)} minutes` : `${age.toFixed(1)} hours`}${pool.fdvUsd ? `; FDV $${fmt(pool.fdvUsd)}` : ''}.`,
  ];
  const unverified = [
    'Token mint/freeze authority and holder concentration are not in this data feed — check the mint on Solscan before trusting it.',
    'Liquidity lock/burn status is unknown; reserve can be pulled by the LP holder.',
    'Score is a heuristic over public pool metrics, not financial advice.',
  ];
  return { action: decision.action, reason: decision.reason, evidence, flags: scored.flags, unverified };
}

/**
 * Run one full agent cycle over normalized pools.
 * onStep(step) is called for each log line: {phase, message}.
 */
export function runCycle(pools, { now = Date.now(), onStep = () => {}, sourceLabel = 'snapshot' } = {}) {
  onStep({ phase: 'scan', message: `Scanning ${pools.length} Solana pools from ${sourceLabel}…` });
  const results = pools.map((pool) => {
    const scored = scorePool(pool, now);
    const decision = decide(pool, scored);
    return { pool, score: scored.score, factors: scored.factors, flags: scored.flags, decision, brief: brief(pool, scored, decision, now) };
  });
  onStep({ phase: 'score', message: `Scored ${results.length} pools on 6 transparent factors (liquidity, turnover, activity, buyers, age, venue).` });
  const counts = { ALERT: 0, WATCH: 0, IGNORE: 0 };
  for (const r of results) counts[r.decision.action]++;
  onStep({ phase: 'decide', message: `Decisions: ${counts.ALERT} ALERT · ${counts.WATCH} WATCH · ${counts.IGNORE} IGNORE.` });
  results.sort((a, b) => b.score - a.score);
  const top = results.find((r) => r.decision.action === 'ALERT') || results[0];
  if (top) onStep({ phase: 'report', message: `Top signal: ${top.pool.name} — ${top.decision.action} (${top.score}/100). ${top.decision.reason}` });
  onStep({ phase: 'report', message: 'Cycle complete. Watchlist holds every ALERT/WATCH pool with its evidence brief.' });
  return { results, counts, ranAt: new Date(now).toISOString() };
}

export function watchlistExport(cycle) {
  return cycle.results
    .filter((r) => r.decision.action !== 'IGNORE')
    .map((r) => ({
      pool: r.pool.name, address: r.pool.address, venue: r.pool.venue,
      action: r.decision.action, healthScore: r.score, reason: r.decision.reason,
      liquidityUsd: r.pool.liquidityUsd, volume24hUsd: r.pool.volume24hUsd,
      uniqueBuyers24h: r.pool.uniqueBuyers24h ?? null,
      geckoterminal: `https://www.geckoterminal.com/solana/pools/${r.pool.address}`,
      solscan: `https://solscan.io/account/${r.pool.address}`,
      flags: r.flags,
    }));
}

export function fmt(n) {
  if (n == null || Number.isNaN(n)) return '0';
  if (Math.abs(n) >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
  if (Math.abs(n) >= 1e3) return `${(n / 1e3).toFixed(1)}k`;
  return `${Math.round(n)}`;
}

/** Normalize a GeckoTerminal pool object into the agent's pool shape. */
export function normalizeGtPool(item) {
  const a = item.attributes || {};
  const tx = a.transactions?.h24 || {};
  const dexId = item.relationships?.dex?.data?.id || 'unknown';
  return {
    address: a.address,
    name: a.name || 'unknown pool',
    venue: dexId,
    createdAt: a.pool_created_at || null,
    liquidityUsd: parseFloat(a.reserve_in_usd || '0') || 0,
    volume24hUsd: parseFloat(a.volume_usd?.h24 || '0') || 0,
    txns24h: (tx.buys || 0) + (tx.sells || 0),
    buys24h: tx.buys ?? null,
    sells24h: tx.sells ?? null,
    uniqueBuyers24h: tx.buyers ?? null,
    fdvUsd: a.fdv_usd ? parseFloat(a.fdv_usd) : null,
    priceChange24h: a.price_change_percentage?.h24 ? parseFloat(a.price_change_percentage.h24) : null,
  };
}
