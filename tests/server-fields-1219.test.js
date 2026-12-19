// 2026-12-19: fields and money actions the server supports now (pararouter.cn): needed-by time, fragile, lobby,
// "Need it faster?" (tip_cents), "Add to your offer" and "Tip your runner" through /api/pay/raise, completion note, auto-confirm time.
const assert = require('node:assert/strict');
const paid = [];
global.wx = { getStorageSync: () => null, setStorageSync() {}, removeStorageSync() {}, showToast() {}, requestPayment(o) { paid.push(o); o.success(); } };
const api = require('../utils/api'), store = require('../utils/store');
store.reset(); store.update(s => { s.language = 'en'; s.profile = { ...s.profile, campusId: 'sip', accountId: '1' }; });
const posts = [];
api.post = async (url, body) => {
  posts.push({ url, body });
  if (url === '/api/orders') return { ok: true, order: { id: 9, type: 'express', ...body, status: 'pending', payment_status: 'paid', is_mine: true, reward: 300 } };
  if (url === '/api/pay/raise') return { ok: true, raise_id: 5, amount_cents: body.amount_cents, pay: { timeStamp: '1', nonceStr: 'n', package: 'p', signType: 'RSA', paySign: 's' } };
  return { ok: true };
};
api.get = async (url) => (url === '/api/pay/raise/5/status' ? { ok: true, status: 'paid', credited: true } : { ok: true, published: [], accepted: [], list: [] });
(async () => {
  const orders = require('../utils/xp-orders');
  const day = require('../utils/china-time').dayKey(Date.now() + 86400000);
  await orders.act('create', { data: { category: 'parcel', parcelItems: [{ size: 'small', code: '1-2-3' }], dorm: 'D01', room: '301', phone: '13800000000', deliveryDate: day, deadline: '18:00', fragile: true, lobbyPickupAllowed: true, tip: 1.88 } });
  const sent = posts.find(p => p.url === '/api/orders').body;
  assert.equal(sent.deliver_by, Date.parse(day + 'T18:00:00+08:00'));
  assert.equal(sent.fragile, true);
  assert.equal(sent.lobby_ok, true);
  assert.equal(sent.tip_cents, 188, 'Need it faster? reaches the server');

  const r = orders.toRequest({ id: 3, type: 'express', status: 'pending', deliver_by: Date.parse(day + 'T18:00:00+08:00'), fragile: true, lobby_ok: true, raise_cents: 188, reward: 488 });
  assert.equal(r.deadline, '18:00');
  assert.equal(r.fragile, true);
  assert.equal(r.lobbyPickupAllowed, true);
  assert.equal(r.raised, 1.88);
  const t = orders.toRequest({ id: 4, type: 'other', status: 'completed', tip_cents: 200, reward: 700, delivery_note: 'Receipt total ¥12.00', auto_confirm_at_ms: 123, buy_refund_cents: 800, buy_refund_status: 'pending' });
  assert.equal(t.taskTip, 2);
  assert.equal(t.completionNote, 'Receipt total ¥12.00');
  assert.equal(t.autoConfirmAt, 123);
  assert.equal(t.buyRefund, 8);

  await orders.act('raise', { id: 'xp-9', amount: 3.88 });
  const raise = posts.filter(p => p.url === '/api/pay/raise');
  assert.equal(raise[0].body.amount_cents, 388);
  assert.ok(/^offer-9-/.test(raise[0].body.offer_request_key));
  await orders.act('taskTip', { id: 'xp-4', amount: 2 });
  const tips = posts.filter(p => p.url === '/api/pay/raise');
  assert.equal(tips[1].body.amount_cents, 200);
  assert.ok(/^tip-4-/.test(tips[1].body.tip_request_key));
  assert.equal(paid.length, 2, 'both open WeChat Pay');
  console.log('Server fields 2026-12-19: parcel deliver_by/fragile/lobby/tip, offers and tips via /api/pay/raise passed');
})().catch(e => { console.error(e); process.exit(1); });
