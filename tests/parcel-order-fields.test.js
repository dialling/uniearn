// 2026-12-13: what the parcel form collects reaches the server: the note, and Extra large under the server's name (xlarge)
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
global.wx = { getStorageSync: () => null, setStorageSync() {}, removeStorageSync() {}, showToast() {} };
const api = require('../utils/api'), store = require('../utils/store');
store.reset(); store.update(s => { s.language = 'en'; s.profile = { ...s.profile, campusId: 'taicang', accountId: '1' }; });
let sent = null;
api.post = async (url, body) => { if (url === '/api/orders') { sent = body; return { ok: true, order: { id: 7, ...body, status: 'pending', payment_status: 'paid', is_mine: true, price_cents: 1000 } }; } return { ok: true }; };
api.get = async () => ({});
(async () => {
  const orders = require('../utils/xp-orders');
  const r = await orders.act('create', { data: { category: 'parcel', description: 'Knock when you arrive', parcelItems: [{ size: 'oversized', code: '' }], dorm: '3号楼', room: '305', phone: '13800000000' } });
  assert.equal(sent.description, 'Knock when you arrive');
  assert.deepEqual(sent.size_items, { xlarge: 1 });
  assert.deepEqual(r.request.parcelItems.map(x => x.size), ['oversized'], 'and reads back as Extra large');
  // English pages name the Taicang dorm in English
  const f = require('../utils/workflow');
  assert.equal(f.view({ ...r.request, dorm: '3号楼', room: '305' }, 'en').destinationDisplay, 'Building 3 · Room 305');
  assert.equal(f.view({ ...r.request, dorm: '3号楼', room: '305' }, 'zh').destinationDisplay, '3号楼 · 305 室');
  // a ride leaves the hall once its time has passed
  const c = require('../utils/carpool'), at = Date.now() - 60000, title = c.title({ from: 'A', to: 'B', at, seats: 1 }, false);
  assert.equal(c.past({ title, dueAt: at }), true); assert.equal(c.past({ title, dueAt: Date.now() + 60000 }), false); assert.equal(c.past({ title: 'Other task', dueAt: at }), false);
  // money buttons the server cannot do stay hidden behind one switch
  assert.equal(require('../utils/feature-flags').extraOffer, true, 'the server takes offers and tips now (raise.js)');
  const read = x => fs.readFileSync(path.join(__dirname, '..', x), 'utf8');
  for (const p of ['pages/task/index.wxml', 'pages/request/index.wxml']) assert.ok(read(p).includes('<view wx:if="{{extraOffer}}" class="offer-options">'), p);
  assert.ok(read('pages/create/index.wxml').includes('<view wx:if="{{extraOffer}}" class="step-card pc-price">'));
  console.log('parcel order fields ok');
})().catch(e => { console.error(e); process.exit(1); });
