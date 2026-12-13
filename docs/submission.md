# Superteam Earn submission draft — CoinGecko Long Tail, AI Agents track

**Project name:** PoolWatch Agent

**One-liner:** PoolWatch Agent — an autonomous agent that scans new Solana pools, scores each one's risk with transparent rules, decides IGNORE / WATCH / ALERT, and writes an evidence brief for everything it flags, powered by CoinGecko + GeckoTerminal data.

**Description:**
Thousands of pools launch on Solana every day; no human can watch them all, and most deserve to be ignored. PoolWatch Agent works that long tail autonomously in a visible loop: scan → score → decide → report. It pulls the newest and trending Solana pools from GeckoTerminal (CoinGecko's onchain product) plus SOL context from the CoinGecko API, logs every tool call, scores each pool 0–100 on six published factors (liquidity reserve, volume/liquidity turnover with a wash-trading guard, transaction activity, unique-buyer breadth, pool age, venue), and decides IGNORE / WATCH / ALERT with a one-sentence numeric reason. ALERT requires health ≥ 75, liquidity ≥ $10k and ≥ 25 unique buyers, so most new pools are ignored — in the bundled snapshot cycle, 79 pools scanned produced 16 ALERT, 22 WATCH and 41 IGNORE. Every flagged pool gets an evidence brief: what was found, the proof, risk flags, and honestly what the agent cannot verify (mint authority, holder concentration, LP lock status). The watchlist exports as JSON or text, auto-scan re-runs the cycle on an interval, and the identical agent core runs headless in a terminal (`npm run agent -- --live`). The agent never trades, never signs, never touches a wallet.

**Track fit:** AI Agents — an agent doing real work on live market/onchain data: monitoring, research, decisions and reporting on Solana, with transparent reasoning instead of a black box.

**Links:**
- Live app: https://yasmeera.github.io/poolwatch-agent/
- GitHub repo: https://github.com/yasmeera/poolwatch-agent
- Demo video (≤3 min): docs/demo.mp4 in repo (upload to YouTube/Loom/X before submitting)
- Builder X: @Loxoury1

**How to run:** `npm run dev` (zero dependencies, Node ≥18), then open http://localhost:4175. Headless: `npm run agent -- --live`. Tests: `npm test`.

---

## Form answers (copy-ready)

**Link to Your Submission:**
```
yasmeera.github.io/poolwatch-agent/
```

**Public GitHub repository:**
```
github.com/yasmeera/poolwatch-agent
```

**Demo video:** (link X/YouTube/Loom setelah upload docs/demo.mp4)

**Project name and one-line pitch:**
```
PoolWatch Agent — an autonomous agent that scans new Solana pools, scores each one's risk with transparent rules, decides IGNORE / WATCH / ALERT, and writes an evidence brief for everything it flags, powered by CoinGecko data.
```

**What role does Coingecko API play in your project?**
```
CoinGecko data is the agent's only market-data source and the core of every cycle. GeckoTerminal, CoinGecko's onchain product, supplies every pool the agent scans — newest and trending Solana pools with reserve liquidity, 24h volume, transaction counts, unique buyers, venue and creation time — and the agent logs each API call as a tool call in its console. The CoinGecko API supplies SOL price and 24h change as market context for each cycle. With a Demo/Pro key in .env, onchain calls route through the CoinGecko API /onchain endpoints; keyless public mode works out of the box, with a bundled snapshot fallback so the agent always completes a cycle even under rate limits. Without CoinGecko data there is no scan, no score and no decision.
```

**How does your project use Solana?**
```
The agent's entire workload is Solana-native: it monitors real Solana DEX pools across Pump.fun, PumpSwap, Raydium, Meteora, Orca and other venues, decides which deserve human attention, and every decision links to the pool on GeckoTerminal and the pool account on Solscan for onchain verification. Each evidence brief explicitly lists what public pool data cannot prove — mint/freeze authority, holder concentration, LP lock/burn status — and points the human to Solscan to check before trusting any pool. The agent itself never trades, signs, or touches a wallet.
```

**Team members' X handles:**
```
@Loxoury1
```

**Any feedback on building with Coingecko API?**
```
The public GeckoTerminal API was easy to build an agent on — pool objects already carry reserves, volume, transactions and unique buyers, which map directly onto risk factors. Rate limits on the keyless tier are the main constraint for a monitoring loop, so the agent paces calls, backs off, and falls back to a bundled snapshot; a Demo key path via .env is supported in the repo.
```

**Anything Else?**
```
How to run: npm run dev (zero dependencies, Node 18+), then open http://localhost:4175. Headless agent: npm run agent -- --live. Scoring tests: npm test (synthetic pools with hand-calculated expected scores). The web console and CLI share the same agent core (public/agent-core.js). Methodology, weights and limitations are documented in the README and in-app.
```
