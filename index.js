import 'dotenv/config';
import express from 'express';
import bodyParser from 'body-parser';
import cors from 'cors';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(cors());
app.use(bodyParser.json());

const PORT = process.env.PORT || 3000;
const BOT_TOKEN = process.env.BOT_TOKEN || "BOT_TOKEN_HERE";
const TON_WALLET_ADDRESS = process.env.TON_WALLET_ADDRESS || "PUT_TON_ADDRESS_HERE";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "";

// Load config
const pricing = JSON.parse(fs.readFileSync(path.join(__dirname, 'config', 'pricing.json'), 'utf-8'));
const game = JSON.parse(fs.readFileSync(path.join(__dirname, 'config', 'game.json'), 'utf-8'));

// Stores
const users = new Map();
const purchases = new Map();
let purchaseSeq = 1;

function validateInitData(initData) {
  try {
    const params = new URLSearchParams(initData);
    const hash = params.get('hash');
    params.delete('hash');
    const dataCheckString = Array.from(params.entries())
      .sort(([a],[b]) => a.localeCompare(b))
      .map(([k,v]) => `${k}=${v}`)
      .join('\n');
    const secret = crypto.createHash('sha256').update(BOT_TOKEN).digest();
    const hmac = crypto.createHmac('sha256', secret).update(dataCheckString).digest('hex');
    if (hmac !== hash) return null;
    const user = JSON.parse(params.get('user'));
    return user;
  } catch (e) { return null; }
}

function getOrCreateUser(tg_id, username=null) {
  if (!users.has(tg_id)) {
    const serverSeed = crypto.randomBytes(32).toString('hex');
    const serverSeedHash = crypto.createHash('sha256').update(serverSeed).digest('hex');
    users.set(tg_id, { 
      id: tg_id, username, balance: 0, production: 0, 
      images: [{ level: 1 }], 
      serverSeed, serverSeedHash, nonce: 0, history: [] 
    });
    recalcProduction(users.get(tg_id));
  }
  return users.get(tg_id);
}

function imageProduction(level) {
  const base = Number(game.image_base_production);
  const growth = Number(game.level_growth);
  return base * Math.pow(growth, Math.max(0, level - 1));
}

function recalcProduction(u) {
  u.production = u.images.reduce((sum, img) => sum + imageProduction(img.level), 0);
}

// --- Admin Middleware ---
function requireAdmin(req, res, next) {
  const pass = req.headers['x-admin-password'];
  if (!ADMIN_PASSWORD || pass !== ADMIN_PASSWORD) {
    return res.status(403).json({ error: 'forbidden' });
  }
  next();
}

// --- APIs ---

app.get('/store/boxes', (req, res) => {
  res.json({ boxes: Object.entries(pricing).map(([code, p]) => ({
    code, price_ton: p.ton, price_stars: p.stars, reward_letcoin: p.reward_letcoin
  })) });
});

app.post('/payments/ton/create', (req, res) => {
  const { initData, box_code } = req.body || {};
  const user = validateInitData(initData);
  if (!user) return res.status(401).json({ error: 'invalid_initData' });
  if (!pricing[box_code]) return res.status(400).json({ error: 'box_not_found' });
  const tg_id = String(user.id);
  getOrCreateUser(tg_id, user.username || null);

  const purchase_id = purchaseSeq++;
  purchases.set(purchase_id, { tg_id, box_code, status: 'pending', method: 'TON' });

  res.json({
    purchase_id,
    to_address: TON_WALLET_ADDRESS,
    amount_ton: pricing[box_code].ton,
    comment: `Letcoin ${box_code} #${purchase_id}`
  });
});

app.post('/payments/ton/confirm', (req, res) => {
  const { purchase_id } = req.body || {};
  const p = purchases.get(Number(purchase_id));
  if (!p) return res.status(404).json({ error: 'purchase_not_found' });
  if (p.status !== 'pending') return res.status(400).json({ error: 'bad_status' });
  p.status = 'paid';

  const u = users.get(p.tg_id);
  const reward = pricing[p.box_code].reward_letcoin;
  u.balance += reward;
  const entry = { id: Number(purchase_id), box: p.box_code, method: p.method, reward: { type:'letcoin', amount: reward }, when: Date.now() };
  u.history.unshift(entry);
  if (u.history.length > 200) u.history.pop();
  p.status = 'opened';
  return res.json({ ok: true, opened: true, reward });
});

app.post('/payments/stars/create', (req, res) => {
  const { initData, box_code } = req.body || {};
  const user = validateInitData(initData);
  if (!user) return res.status(401).json({ error: 'invalid_initData' });
  if (!pricing[box_code]) return res.status(400).json({ error: 'box_not_found' });
  const tg_id = String(user.id);
  getOrCreateUser(tg_id, user.username || null);

  const purchase_id = purchaseSeq++;
  purchases.set(purchase_id, { tg_id, box_code, status: 'pending', method: 'STARS' });

  res.json({ purchase_id, stars: pricing[box_code].stars, title: box_code, description: 'Letcoin Box' });
});

app.post('/payments/stars/confirm', (req, res) => {
  const { purchase_id } = req.body || {};
  const p = purchases.get(Number(purchase_id));
  if (!p) return res.status(404).json({ error: 'purchase_not_found' });
  if (p.status !== 'pending') return res.status(400).json({ error: 'bad_status' });
  p.status = 'paid';

  const u = users.get(p.tg_id);
  const reward = pricing[p.box_code].reward_letcoin;
  u.balance += reward;
  const entry = { id: Number(purchase_id), box: p.box_code, method: p.method, reward: { type:'letcoin', amount: reward }, when: Date.now() };
  u.history.unshift(entry);
  if (u.history.length > 200) u.history.pop();
  p.status = 'opened';
  return res.json({ ok: true, opened: true, reward });
});

app.post('/store/open', (req, res) => {
  const { initData, purchase_id } = req.body || {};
  const user = validateInitData(initData);
  if (!user) return res.status(401).json({ error: 'invalid_initData' });
  const p = purchases.get(Number(purchase_id));
  if (!p || p.tg_id !== String(user.id)) return res.status(404).json({ error: 'purchase_not_found' });
  if (p.status !== 'opened') return res.status(400).json({ error: 'not_opened' });
  const reward = pricing[p.box_code].reward_letcoin;
  res.json({ result: { type:'letcoin', amount: reward } });
});

function upgradeCost(currentLevel) {
  const cheapCap = Number(game.cheap_level_cap);
  const baseCheap = Number(game.cheap_base_cost);
  const growth = Number(game.level_growth);
  if (currentLevel < cheapCap) {
    const cost = Math.round(baseCheap * Math.pow(growth, currentLevel - 1));
    return Math.min(cost, 500000 - 1);
  } else {
    const over = currentLevel - (cheapCap - 1);
    return Number(game.expensive_base_cost) * Math.pow(2, over - 1);
  }
}

app.post('/me', (req, res) => {
  const { initData } = req.body || {};
  const user = validateInitData(initData);
  if (!user) return res.status(401).json({ error: 'invalid_initData' });
  const u = getOrCreateUser(String(user.id), user.username || null);
  const img = u.images[0];
  const nextCost = upgradeCost(img.level);
  const prod = imageProduction(img.level);
  res.json({ balance_letcoin: u.balance, production_total: u.production, image: { level: img.level, production: prod, next_cost: nextCost } });
});

app.post('/upgrade', (req, res) => {
  const { initData } = req.body || {};
  const user = validateInitData(initData);
  if (!user) return res.status(401).json({ error: 'invalid_initData' });
  const u = getOrCreateUser(String(user.id), user.username || null);
  const img = u.images[0];
  const cost = upgradeCost(img.level);
  if (u.balance < cost) return res.status(400).json({ error: 'insufficient_balance', need: cost - u.balance });
  u.balance -= cost;
  img.level += 1;
  recalcProduction(u);
  const prod = imageProduction(img.level);
  const nextCost = upgradeCost(img.level);
  res.json({ ok: true, new_level: img.level, production: prod, next_cost: nextCost, balance_letcoin: u.balance });
});

app.post('/purchases/history', (req, res) => {
  const { initData } = req.body || {};
  const user = validateInitData(initData);
  if (!user) return res.status(401).json({ error: 'invalid_initData' });
  const u = getOrCreateUser(String(user.id), user.username || null);
  res.json({ history: u.history, balance_letcoin: u.balance });
});

app.get('/admin/overview', (req, res) => {
  const pass = req.headers['x-admin-password'];
  if (!ADMIN_PASSWORD || pass !== ADMIN_PASSWORD) {
    return res.status(403).json({ error: 'forbidden' });
  }
  const totalUsers = users.size;
  const totalPurchases = Array.from(purchases.values()).length;
  const totalLetcoin = Array.from(users.values()).reduce((s,u) => s + u.balance, 0);
  res.json({ totalUsers, totalPurchases, totalLetcoin, pricing, game });
});

app.post('/admin/set-pricing', (req, res) => {
  const pass = req.headers['x-admin-password'];
  if (!ADMIN_PASSWORD || pass !== ADMIN_PASSWORD) {
    return res.status(403).json({ error: 'forbidden' });
  }
  const { newPricing } = req.body || {};
  if (!newPricing) return res.status(400).json({ error: 'missing_newPricing' });
  Object.assign(pricing, newPricing);
  fs.writeFileSync(path.join(__dirname, 'config', 'pricing.json'), JSON.stringify(pricing, null, 2));
  res.json({ ok: true, pricing });
});

app.post('/admin/set-game', (req, res) => {
  const pass = req.headers['x-admin-password'];
  if (!ADMIN_PASSWORD || pass !== ADMIN_PASSWORD) {
    return res.status(403).json({ error: 'forbidden' });
  }
  const { newGame } = req.body || {};
  if (!newGame) return res.status(400).json({ error: 'missing_newGame' });
  Object.assign(game, newGame);
  fs.writeFileSync(path.join(__dirname, 'config', 'game.json'), JSON.stringify(game, null, 2));
  res.json({ ok: true, game });
});

app.listen(PORT, () => {
  console.log(`Letcoin backend :${PORT} (TON -> ${TON_WALLET_ADDRESS})`);
});
