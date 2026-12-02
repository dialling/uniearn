const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

(async () => {
  const uploaded = [];
  global.wx = {
    getStorageSync: (k) => (k === 'token' ? 'tok-test' : ''),
    setStorageSync: () => {},
    uploadFile(opts) {
      uploaded.push(opts);
      const url = opts.url.includes('/api/cs/upload')
        ? '/uploads/cs/cs_1.jpg'
        : opts.url.includes('/api/orders/proof')
          ? '/uploads/proofs/proof_1.jpg'
          : '/uploads/orders/order_1.jpg';
      opts.success({ statusCode: 200, data: JSON.stringify({ ok: true, url }) });
    },
  };
  global.getApp = () => ({ globalData: {} });

  const xpOrders = require('../utils/xp-orders');
  const csRes = await xpOrders.upload('wxfile://tmp/a.jpg', 'cs');
  assert.equal(csRes.url, '/uploads/cs/cs_1.jpg');
  assert(uploaded[0].url.endsWith('/api/cs/upload'), 'cs kind must upload to /api/cs/upload');

  const proofRes = await xpOrders.upload('wxfile://tmp/a.jpg', 'proof');
  assert.equal(proofRes.url, '/uploads/proofs/proof_1.jpg');
  assert(uploaded[1].url.endsWith('/api/orders/proof'), 'proof kind must upload to /api/orders/proof');

  const orderRes = await xpOrders.upload('wxfile://tmp/a.jpg');
  assert.equal(orderRes.url, '/uploads/orders/order_1.jpg');
  assert(uploaded[2].url.endsWith('/api/orders/upload'), 'default kind must upload to /api/orders/upload');

  const supportChatJs = fs.readFileSync(path.join(__dirname, '../pages/support-chat/index.js'), 'utf8');
  assert(supportChatJs.includes("orders.upload(path,'cs')"), 'support-chat sendPhoto must pass cs kind');

  const taskJs = fs.readFileSync(path.join(__dirname, '../pages/task/index.js'), 'utf8');
  assert(taskJs.includes("orders.upload(photo,'proof')"), 'task done photo must pass proof kind');

  console.log('Support chat & task proof upload endpoints verified.');
})().catch((e) => { console.error(e); process.exitCode = 1; });
