// Backend URL
const WEB_API_BASE = "http://localhost:3000";

const tg = window.Telegram?.WebApp;
if (tg) tg.ready();

const boxesEl = document.getElementById('boxes');
const histEl = document.getElementById('history');
const upgEl = document.getElementById('upgrade');
const toastEl = document.getElementById('toast');

function toast(txt) {
  toastEl.textContent = txt;
  toastEl.classList.add('show');
  setTimeout(()=> toastEl.classList.remove('show'), 2800);
}

async function api(path, body) {
  const r = await fetch(WEB_API_BASE + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body || {})
  });
  const j = await r.json().catch(()=>({}));
  if (!r.ok) throw new Error(j.error || "api_error");
  return j;
}

async function fetchBoxes() {
  const r = await fetch(WEB_API_BASE + "/store/boxes");
  const data = await r.json();
  renderBoxes(data.boxes);
}

function renderBoxes(boxes) {
  boxesEl.innerHTML = "";
  boxes.forEach(b => {
    const card = document.createElement('div');
    card.className = 'card';
    card.innerHTML = `
      <div class="name">${b.code.replace('BOX_','').toLowerCase()}</div>
      <div class="price">💎 ${b.price_ton} TON · ⭐ ${b.price_stars} Stars</div>
      <div class="small">🎁 يعطي: ${b.reward_letcoin.toLocaleString()} LEC</div>
      <div class="btns">
        <button class="primary">ادفع TON</button>
        <button class="secondary">ادفع Stars</button>
      </div>
    `;
    const [btnTon, btnStars] = card.querySelectorAll('button');
    const initData = tg?.initData || "";
    btnTon.onclick = async () => {
      try {
        const info = await api("/payments/ton/create", { initData, box_code: b.code });
        // TODO: integrate TonConnect; for now we confirm instantly (stub)
        const confirm = await api("/payments/ton/confirm", { purchase_id: info.purchase_id });
        if (confirm.opened) {
          toast(`🎉 أضفنا ${confirm.reward.toLocaleString()} LEC إلى رصيدك`);
          await loadMe(); await loadHistory();
        }
      } catch (e) { toast("TON: " + e.message); }
    };
    btnStars.onclick = async () => {
      try {
        const info = await api("/payments/stars/create", { initData, box_code: b.code });
        const confirm = await api("/payments/stars/confirm", { purchase_id: info.purchase_id });
        if (confirm.opened) {
          toast(`🎉 أضفنا ${confirm.reward.toLocaleString()} LEC إلى رصيدك`);
          await loadMe(); await loadHistory();
        }
      } catch (e) { toast("Stars: " + e.message); }
    };
    boxesEl.appendChild(card);
  });
}

async function loadHistory() {
  const initData = tg?.initData || "";
  const j = await api("/purchases/history", { initData });
  histEl.innerHTML = (j.history || []).map(e => {
    const t = new Date(e.when).toLocaleString();
    const reward = e.reward.amount.toLocaleString();
    return `<div class="row small">#${e.id} • ${e.box} • ${e.method} • +${reward} LEC • ${t}</div>`;
  }).join('') || '<div class="small">لا يوجد عمليات بعد</div>';
}

async function loadMe() {
  const initData = tg?.initData || "";
  const me = await api("/me", { initData });
  upgEl.innerHTML = `
    <div class="row"><div>المستوى الحالي: <b>${me.image.level}</b></div><div>الإنتاج: <b>${me.image.production.toFixed(2)}</b> LEC/s</div></div>
    <div class="row"><div>الرصيد: <b>${me.balance_letcoin.toLocaleString()}</b> LEC</div><div>تكلفة الترقية: <b>${me.image.next_cost.toLocaleString()}</b> LEC</div></div>
    <div class="row"><button id="upgradeBtn" class="primary">ترقية الصورة</button></div>
  `;
  document.getElementById('upgradeBtn').onclick = async () => {
    try {
      const r = await api("/upgrade", { initData });
      toast(`تمت الترقية للمستوى ${r.new_level}!`);
      await loadMe();
    } catch (e) { toast(e.message); }
  };
}

fetchBoxes().then(loadMe).then(loadHistory).catch(err => toast(err.message));
