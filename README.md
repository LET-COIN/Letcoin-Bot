# Letcoin Mini‑App — v3 (Instant Open + Admin + Upgrades)

**Features:**
- Instant open after payment (TON / Stars stubs).
- Fixed Letcoin rewards per box:
  - Legendary: 50,000,000
  - Epic: 13,000,000
  - Rare (كبير): 4,000,000
  - Uncommon (متوسط): 700,000
  - Common (صغير): 100,000
- Per-image production system:
  - Base: 10 LEC/sec
  - Each level adds +26% to **that image** production (geometric).
- Upgrade costs:
  - Levels 1..20: cheap & progressive (formula capped < 500,000).
  - From level 21+: starting 500,000 then doubles every level.
- Admin panel with password (set `ADMIN_PASSWORD` in backend `.env`).
- Embedded Letcoin hero image at `webapp/assets/letcoin.png`.

## Quick Start
Backend:
```
cd backend
npm i
cp .env.example .env
npm run dev
```
WebApp:
```
npx serve webapp
# set WEB_API_BASE in webapp/app.js if needed
```
Bot:
```
cd bot
pip install -r requirements.txt
cp .env.example .env
python bot.py
```
