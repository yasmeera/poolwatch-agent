# PoolWatch Agent

**An autonomous agent that works the Solana long tail so you don't have to.** It scans the newest Solana pools, scores each one's risk with transparent rules, decides **IGNORE / WATCH / ALERT**, and writes an evidence brief for everything it flags — in a web console or straight from your terminal.

Built for the CoinGecko Long Tail Hackathon (AI Agents track).

- **Live app:** https://yasmeera.github.io/poolwatch-agent/
- **Demo video:** `docs/demo.mp4` (21 seconds, one full agent cycle)

![Agent console](docs/screenshot-1-console.png)

## The agent loop

PoolWatch is not a dashboard you read; it is an agent that runs a work loop and reports back:

1. **Scan** — pulls the newest + trending Solana pools from GeckoTerminal (CoinGecko's onchain product) and SOL price context from the CoinGecko API. Every tool call is logged live in the console.
2. **Score** — six measured factors per pool, published weights, log scales, no black box (table below).
3. **Decide** — `ALERT` only when health ≥ 75, liquidity ≥ $10k and ≥ 25 unique buyers; `WATCH` from health 40; everything else `IGNORE`. Most new pools are ignored — that is the point. In the bundled snapshot cycle: 79 pools scanned → 16 ALERT, 22 WATCH, 41 IGNORE.
4. **Report** — a decision log with a one-sentence numeric reason per pool, an evidence brief per flagged pool (what was found, proof, and what the agent honestly cannot verify), and an exportable watchlist (JSON or text).

The agent never trades, never signs, never touches a wallet. It monitors and explains; a human decides. Auto-scan mode re-runs the cycle on an interval (30s / 60s / 5m) while the page is open.

![Decision log](docs/screenshot-2-decisions.png)

## Run it

Zero dependencies. Node ≥ 18.

```bash
npm run dev          # web console at http://localhost:4175
npm run agent        # one agent cycle in the terminal (bundled snapshot)
npm run agent -- --live            # fresh GeckoTerminal + CoinGecko data
npm run agent -- --json            # machine-readable watchlist
npm run agent -- --export watchlist.json
npm test             # scoring tests on synthetic pools with known outcomes
npm run fetch-snapshot             # refresh the bundled snapshot from the APIs
```

The web console and the CLI share the exact same agent core (`public/agent-core.js`), so the agent a judge sees in the UI is the agent that runs in a terminal.

Optional API keys (see `.env.example`): with `COINGECKO_DEMO_API_KEY` or `COINGECKO_PRO_API_KEY` set, onchain calls go through the CoinGecko API `/onchain` endpoints instead of the public GeckoTerminal API. No key is required, and no real key is committed.

## Scoring methodology

Health score 0–100. Every factor, its raw input, weight and point contribution is shown in the UI brief.

| Factor | Weight | Rule |
| --- | --- | --- |
| Liquidity reserve | 30 | Log scale: $100 → 0, $100k → full. Thin pools trap exits. |
| Volume / liquidity (24h) | 20 | Rewards genuine trading (sweet spot 0.2×–3×); decays when churn dwarfs the reserve (wash-trading guard). |
| Transactions (24h) | 15 | Log scale: 1 tx → 0, 1,000 tx → full. |
| Unique buyers (24h) | 15 | Log scale: 1 buyer → 0, 500 → full. Breadth beats one whale. |
| Pool age | 10 | Survival credit grows with age, capped at 7 days. |
| Venue | 10 | Established DEX venues earn more credit than fresh launchpads. |

Missing inputs (e.g. unique buyers not reported) are marked `n/a` and weights renormalize over the present factors. Risk flags are raised separately: liquidity under $1k, zero volume, turnover above 10× reserve, fewer than 10 transactions, fewer than 5 unique buyers, sells more than double buys, pool under 1 hour old.

Verified by `npm test`: a dead synthetic pool scores 5.3 (venue credit only) and is IGNORED; a healthy synthetic pool scores exactly the hand-calculated 94.3 and ALERTs; a 50×-turnover wash pool is penalized and flagged; missing-buyer renormalization sums to 100.

![Evidence brief](docs/screenshot-3-brief.png)

## How CoinGecko API is used

CoinGecko data is the agent's only market-data source:

- **GeckoTerminal API** (CoinGecko's onchain DEX product) supplies every pool the agent scans: newest + trending Solana pools with reserve liquidity, 24h volume, transaction counts, unique buyers, venue and creation time. The agent logs each API call as a tool call in its console.
- **CoinGecko API** supplies SOL price and 24h change as market context for every cycle.
- With a Demo/Pro key in `.env`, onchain calls route through the CoinGecko API `/onchain` endpoints (same data model); keyless public mode works out of the box, with a bundled snapshot as fallback so the agent always completes a cycle even under rate limits.
- Attribution is shown in the app footer and next to the data timestamp.

## How Solana is used

The agent's entire workload is Solana-native: it monitors real Solana DEX pools across Pump.fun, PumpSwap, Raydium, Meteora, Orca and other venues, and every decision links out to the pool on GeckoTerminal and the pool account on Solscan for onchain verification. The brief explicitly lists what public pool data cannot prove — mint/freeze authority, holder concentration, LP lock/burn status — and points the human to Solscan to check before trusting any pool.

## Limitations (honest)

- The health score is a heuristic over public pool metrics, **not financial advice** and not a safety guarantee. A high score means "comparatively healthy for a new pool", nothing more.
- Public API data has no holder distribution, mint authority, or LP-lock information; the agent says so in every brief instead of pretending.
- Keyless API rate limits mean live scans are paced; the bundled snapshot keeps the agent runnable offline.
- Venue trust weights are judgment calls, published in `public/agent-core.js` so they can be audited and changed.

![How the agent works](docs/screenshot-4-how.png)

## Project layout

```
public/index.html      agent console UI
public/agent-core.js   shared agent core (scan/score/decide/report) — browser + CLI
public/snapshot.json   bundled pool snapshot (offline fallback)
agent.mjs              CLI agent
server.mjs             zero-dependency dev server
scripts/fetch-snapshot.mjs   snapshot pipeline (GeckoTerminal + CoinGecko)
scripts/test-score.mjs       scoring tests
docs/                  demo video, script, screenshots, submission draft
```

Data: CoinGecko API + GeckoTerminal. MIT license.
