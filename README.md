# Polymarket Live Dashboard v10

V6 keeps the V5 look while adding cleaner wallet clustering, a win-rate floor, and a wallet P&L graph.

## New in v10
- Keeps the **v5-style layout**
- **Wallet P&L graph** card
- **Minimum wallet win-rate filter** (default 70%)
- **Manual vs auto-added wallet separation**
- **Manual-only activity feed by default**
- **Deduped cluster alerts** using unique wallets, not repeated trades
- Keeps the **Vercel server-side proxy** in `/api/snapshot`
- Keeps **Central Time** formatting

## Deploy
1. Unzip this folder
2. Create a GitHub repo
3. Upload the contents of this folder to the repo root
4. Import the repo into Vercel
5. Deploy

## Notes
- `package.json` pins Node 22
- No `vercel.json` needed
- `netlify.toml` is harmless if you also use Vercel

## Controls to tune
- Min arbitrage edge %
- Min arbitrage depth $
- Min 24h market volume $
- Min wallet trade $
- Recent trade window
- Cluster wallet count
- Min wallet win rate %
- Leaderboard min PnL / volume
- Verified-only toggle
- Show auto-added wallets in activity feed

## Notification env vars
Optional:
- `DISCORD_WEBHOOK_URL`
- `TELEGRAM_BOT_TOKEN`
- `TELEGRAM_CHAT_ID`


## New in v10
- Minimum profit-factor filter for tracked wallets
- Wallet P&L graph supports daily, weekly, and monthly windows
- Layout kept close to v6


## New in v10
- Smarter wallet filter: pass if win rate OR profit factor clears the floor.
- Weighted top-wallet ranking.
- Cumulative P&L curve for daily / weekly / monthly windows.
- Top wallets today panel tuned for daily leaderboard selection.


## v10 additions
- Realized and unrealized P&L in wallet summary
- Open position / notional exposure tracking
- Sharpe-style stability scoring for wallet ranking
- All-time cumulative P&L curve window
