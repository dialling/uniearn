// 2026-12-08 (user): the Supermarket tile becomes Shopping, with two choices: Group buy and Buy for me.
// Group buy, version 1: a runner opens a run (one shop, fixed prices, one closing time, one pickup spot);
// students pick items and pay up front, plus a small runner fee per person. No minimums, no partial refunds.
// The server has no group-buy order yet (README rule 4: backend first), so these runs are design samples for the
// ui-design preview, and paying stops with a message instead of creating an order.
const FEE = 2;
const MAX_QTY = 9;
const enabled = id => id === 'market';

// [id, zh name, en name, zh unit, en unit, price]
const SAMPLE = [
  {
    id: 'rtmart', runner: { zh: '李伟', en: 'Li Wei', rating: '4.9', runs: 32 },
    shopZh: '大润发', shopEn: 'RT-Mart', areaZh: '太仓店', areaEn: 'Taicang store',
    closeDayZh: '今天', closeDayEn: 'Today', closeAt: '18:00',
    pickupZh: '3 号楼一楼大厅', pickupEn: 'Dorm 3 lobby', pickupDayZh: '今天', pickupDayEn: 'Today', pickupAt: '20:30', joined: 8,
    items: [
      ['water', '农夫山泉 1.5L', 'Nongfu water 1.5L', '一箱 12 瓶', 'Case of 12', 18],
      ['orange', '赣南脐橙', 'Navel oranges', '2.5 kg 一袋', '2.5 kg bag', 15],
      ['yogurt', '安慕希酸奶', 'Ambrosial yogurt', '4 盒装', '4-pack', 12.9],
      ['tissue', '维达抽纸', 'Vinda tissues', '6 包装', '6-pack', 13.5]
    ]
  },
  {
    id: 'fruit', runner: { zh: '陈雨', en: 'Chen Yu', rating: '5.0', runs: 11 },
    shopZh: '水果批发市场', shopEn: 'Fruit wholesale market', areaZh: '城厢镇', areaEn: 'Chengxiang',
    closeDayZh: '今天', closeDayEn: 'Today', closeAt: '21:00',
    pickupZh: '图书馆南门', pickupEn: 'Library south entrance', pickupDayZh: '明天', pickupDayEn: 'Tomorrow', pickupAt: '12:30', joined: 5,
    items: [
      ['berry', '丹东草莓', 'Strawberries', '500 g 一盒', '500 g box', 19.9],
      ['apple', '烟台苹果', 'Yantai apples', '3 kg 一箱', '3 kg box', 25],
      ['banana', '香蕉', 'Bananas', '1 kg', '1 kg', 6]
    ]
  }
];

const money = n => (Math.round(n * 100) / 100).toFixed(2);
const short = n => { const s = money(n); return s.endsWith('.00') ? s.slice(0, -3) : s; };
const qtyOf = (cart, runId, itemId) => { const q = Number(((cart || {})[runId] || {})[itemId]) || 0; return Math.max(0, Math.min(MAX_QTY, Math.floor(q))); };

function runs(cart, zh) {
  return SAMPLE.map(r => {
    const items = r.items.map(([id, nZh, nEn, uZh, uEn, price]) => {
      const qty = qtyOf(cart, r.id, id);
      return { id, name: zh ? nZh : nEn, unit: zh ? uZh : uEn, price, priceText: short(price), qty, max: qty >= MAX_QTY };
    });
    const count = items.reduce((n, x) => n + x.qty, 0), sub = items.reduce((n, x) => n + x.qty * x.price, 0);
    return {
      id: r.id, initial: (zh ? r.runner.zh : r.runner.en).slice(0, 1), runner: zh ? r.runner.zh : r.runner.en,
      runnerLine: zh ? '跑手 · ' + r.runner.rating + ' 分 · 跑过 ' + r.runner.runs + ' 单' : 'Runner · ' + r.runner.rating + ' · ' + r.runner.runs + ' runs',
      shop: zh ? r.shopZh : r.shopEn, area: zh ? r.areaZh : r.areaEn,
      closeAt: r.closeAt, closeDay: zh ? r.closeDayZh : r.closeDayEn,
      pickup: zh ? r.pickupZh : r.pickupEn, pickupWhen: (zh ? r.pickupDayZh + ' ' : r.pickupDayEn + ' ') + r.pickupAt,
      joinedText: zh ? r.joined + ' 位同学已加入' : r.joined + ' students joined',
      items, count, sub, subText: money(sub), fee: count ? FEE : 0
    };
  });
}

function totals(list) {
  const picked = (list || []).filter(r => r.count);
  const items = picked.reduce((n, r) => n + r.sub, 0), fee = picked.reduce((n, r) => n + r.fee, 0);
  return { count: picked.reduce((n, r) => n + r.count, 0), runs: picked.length, items: money(items), fee: money(fee), total: money(items + fee), picked };
}

// one tap on − or +; returns a new cart
function step(cart, runId, itemId, delta) {
  const run = SAMPLE.find(r => r.id === runId);
  if (!run || !run.items.some(x => x[0] === itemId) || ![1, -1].includes(Number(delta))) return cart || {};
  const next = { ...(cart || {}), [runId]: { ...((cart || {})[runId] || {}) } };
  next[runId][itemId] = Math.max(0, Math.min(MAX_QTY, qtyOf(cart, runId, itemId) + Number(delta)));
  return next;
}

module.exports = { FEE, MAX_QTY, enabled, runs, totals, step, money };
