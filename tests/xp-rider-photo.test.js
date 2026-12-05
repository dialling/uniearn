// 2026-11-29: takeaway placement photos with the team server (merge mode).
// - the photo picked while posting goes with the order (images), it used to be dropped;
// - Upload on the order details page used to fail with "该操作尚未接入西浦跑后端：riderPhoto". Photos added after
//   posting stay on the poster's card and reach the runner in the order chat once the order is accepted.
const assert = require('node:assert/strict');

const storage = { token: 't', user: { id: 7, nickname: 'Poster' } };
const posts = [];
let status = 'pending';
global.getApp = () => ({ globalData: {} });
global.wx = {
  getStorageSync: k => storage[k] ?? null,
  setStorageSync: (k, v) => { storage[k] = v; },
  removeStorageSync: k => { delete storage[k]; },
  request({ url, method, data, success }) {
    const path = url.replace(/^https?:\/\/[^/]+/, '');
    if (method === 'POST') posts.push({ path, data });
    const order = { id: 41, publisher_id: 7, type: 'food', pickup_location: '丰食汇KFC外卖柜', delivery_location: '文缘 D01 302',
      status, runner_id: status === 'pending' ? null : 9, price_cents: 400, created_at: '2026-11-29 10:00:00' };
    success({ statusCode: 200, data: { ok: true, ...(path.startsWith('/api/orders/mine') ? { published: [order], accepted: [] } : {}) } });
  }
};
const xp = require('../utils/xp-orders.js');

const body = xp.bodyOf({ category: 'takeout', station: '丰食汇KFC外卖柜', dorm: 'Wenyuan D01', room: '302', bags: 1, price: 4, riderPhoto: 'https://x/at-post.jpg' });
assert.deepEqual(body.images, ['https://x/at-post.jpg'], 'the placement photo picked while posting is sent with the order');

(async () => {
  await xp.mine();
  const res = await xp.act('riderPhoto', { id: 'xp-41', photos: ['https://x/a.jpg'], replace: true });
  assert.equal(res.ok, true, 'Upload works with the team server');
  let [row] = await xp.mine();
  assert.deepEqual(row.riderPhotos, ['https://x/a.jpg'], 'the photo stays on the poster card after a refresh');
  assert.equal(posts.filter(p => p.path.startsWith('/api/messages/order/')).length, 0, 'nothing sent before a runner accepts');

  status = 'accepted';
  await xp.mine();
  await new Promise(r => setTimeout(r, 20));
  const sent = posts.filter(p => p.path === '/api/messages/order/41');
  assert.equal(sent.length, 1, 'sent once to the runner in the order chat');
  assert.equal(sent[0].data.image, 'https://x/a.jpg');
  assert.equal(sent[0].data.content, '[uniearn:placement-photo]', 'tagged so it shows on the card, not in the chat');
  await xp.mine();
  await new Promise(r => setTimeout(r, 20));
  assert.equal(posts.filter(p => p.path === '/api/messages/order/41').length, 1, 'never sent twice');
  console.log('Takeaway placement photos work with the team server');
})().catch(e => { console.error(e); process.exit(1); });

// the runner's phone: the tagged photo goes on the job card and never shows as a chat bubble
(async () => {
  await new Promise(r => setTimeout(r, 100));
  for (const k of Object.keys(require.cache)) if (/utils[\/]/.test(k)) delete require.cache[k];
  for (const k of Object.keys(storage)) delete storage[k];
  Object.assign(storage, { token: 'r', user: { id: 9, nickname: 'Runner' } });
  const tagged = { id: 1, content: '[uniearn:placement-photo]', image: 'https://x/a.jpg', sender_id: 7, created_at: '2026-11-29 10:05:00' };
  const text = { id: 2, content: 'Bag is on the left', image: '', sender_id: 7, created_at: '2026-11-29 10:06:00' };
  const job = { id: 42, publisher_id: 7, runner_id: 9, type: 'food', pickup_location: '丰食汇KFC外卖柜', delivery_location: '文缘 D01 302',
    status: 'accepted', price_cents: 400, created_at: '2026-11-29 10:00:00', unread_chat: 2 };
  global.wx.request = ({ url, success }) => {
    const path = url.replace(/^https?:\/\/[^/]+/, '');
    const data = path.startsWith('/api/orders/mine') ? { published: [], accepted: [job] }
      : path === '/api/messages/order/42' ? { messages: [tagged, text] } : {};
    success({ statusCode: 200, data: { ok: true, ...data } });
  };
  const xp2 = require('../utils/xp-orders.js'), store2 = require('../utils/store.js');
  await xp2.mine();
  await new Promise(r => setTimeout(r, 30));
  let row = store2.get().requests.find(r => r.id === 'xp-42');
  assert.deepEqual(row.riderPhotos, ['https://x/a.jpg'], 'the photo is on the runner job card');
  assert.equal(row.unread, 1, 'the photo is not counted as an unread chat message; the text still is');
  await xp2.mine();
  row = store2.get().requests.find(r => r.id === 'xp-42');
  assert.deepEqual(row.riderPhotos, ['https://x/a.jpg'], 'still there after a refresh');
  console.log('The runner sees placement photos on the job card, not in the chat');
})().catch(e => { console.error(e); process.exit(1); });
