// 2026-11-27: the poster saw their own order, taken by another runner, as if they had taken it themselves.
// /api/orders/mine can list a posted order in `accepted` too; only the real runner may see it as theirs to run.
const assert = require('node:assert/strict');

const storage = { token: 't', user: { id: 7, nickname: 'Poster' } };
let mineBody = {};
global.getApp = () => ({ globalData: {} });
global.wx = {
  getStorageSync: k => storage[k] ?? null,
  setStorageSync: (k, v) => { storage[k] = v; },
  removeStorageSync: k => { delete storage[k]; },
  request({ url, success }) {
    const path = url.replace(/^https?:\/\/[^/]+/, '');
    success({ statusCode: 200, data: { ok: true, ...(path.startsWith('/api/orders/mine') ? mineBody : {}) } });
  }
};
const xp = require('../utils/xp-orders.js');
const order = extra => ({ id: 31, publisher_id: 7, type: 'express', pickup_location: '翰林妈妈驿站', delivery_location: '文星 A03 333',
  status: 'accepted', price_cents: 300, created_at: '2026-11-27 10:00:00', ...extra });

(async () => {
  // someone else (id 9) took my order, and the server lists it in both lists
  mineBody = { published: [order({ runner_id: 9 })], accepted: [order({ runner_id: 9 })] };
  let [r] = await xp.mine();
  assert.equal(r.isMine, true, 'still my order');
  assert.equal(r.isRunner, false, 'not shown as taken by me');

  // only in `accepted`, but I posted it and someone else runs it
  mineBody = { published: [], accepted: [order({ acceptor: { id: 9 } })] };
  [r] = await xp.mine();
  assert.equal(r.isRunner, false);
  assert.equal(r.isMine, true);

  // the server says plainly I am not the runner
  mineBody = { published: [order({})], accepted: [order({ is_runner: false })] };
  [r] = await xp.mine();
  assert.equal(r.isRunner, false);

  // a job I really took is still mine to run
  mineBody = { published: [], accepted: [order({ publisher_id: 9, runner_id: 7 })] };
  [r] = await xp.mine();
  assert.equal(r.isRunner, true);
  assert.equal(r.isMine, false);

  // older server: no runner id at all on someone else's order in `accepted` → I took it
  mineBody = { published: [], accepted: [order({ publisher_id: 9 })] };
  [r] = await xp.mine();
  assert.equal(r.isRunner, true);

  console.log('My own order taken by someone else is never shown as taken by me');
})().catch(e => { console.error(e); process.exit(1); });
