# Demo video script — PoolWatch Agent (≤ 3 minutes; recorded cut is 21s)

Record screen at 1280×800 or 1080p, app open at the top. Speak the narration, or use captions.
The bundled `demo.mp4` shows one full agent cycle end to end.

## Shot 1 — Hook (0:00–0:15) · Console + Run agent
**Narration:** "Thousands of pools launch on Solana every day. PoolWatch is an agent that works that long tail for you — it scans, scores, decides, and reports. Watch one cycle."
**Action:** Click **Run agent**; let the tool-call log stream.

## Shot 2 — Decisions (0:15–0:45) · KPI cards + decision log
**Narration:** "Seventy-nine pools scanned. Sixteen alerts, twenty-two watch, forty-one ignored — most new pools deserve to be ignored, and the agent says why, in numbers, for every single one."
**Action:** Scroll to KPI cards, then the decision log; click the ALERT filter.

## Shot 3 — Evidence brief (0:45–1:20) · Top ALERT pool
**Narration:** "Open an alert and you get the evidence: liquidity, volume, unique buyers — plus the risk flags, and what the agent honestly cannot verify, like mint authority and LP locks. The score is six published factors, no black box."
**Action:** Click the top ALERT row; scroll through evidence, flags and factor bars.

## Shot 4 — Agent in the terminal (1:20–1:45) · CLI
**Narration:** "The same agent core runs headless: npm run agent, live data, decision log and an exportable watchlist. It never trades and never touches a wallet — it monitors and explains; a human decides."
**Action:** Terminal: `npm run agent -- --live`; show the decision log; export watchlist JSON.

## End card (1:45–1:50)
Text on screen: "PoolWatch Agent · Data: CoinGecko API + GeckoTerminal · github.com/yasmeera/poolwatch-agent"
