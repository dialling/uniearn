// 2026-12-01: end-to-end test for restored original XP mobile admin (4 pages):
// - pages/admin/index (login isolated from student session, stats, runners, reports, CS list, broadcast)
// - pages/admin/cs-chat/cs-chat (CS + report thread, relative image URLs, text & image replies, preview)
// - pages/admin/orders/orders (list, decorate, photo URLs, action sheet)
// - pages/admin/users/users (list, student photo URLs, approve/ban)
// - Static template check: every bindtap/catchtap/bindinput/bindconfirm/bindchange matches a real Page method.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const storage = { token: 'student-token-untouched', user: { id: 99, nickname: 'Student', role: 'student' } };
const posts = [];
const uploads = [];
const navigated = [];
let previewed = null;
let csMessages = [
  { id: 1, direction: 'user', type: 'image', content: '', image: '/uploads/cs/u1.jpg', created_at: '2026-12-01 16:05:00' },
  { id: 2, direction: 'admin', type: 'text', content: '您好，有什么可以帮您？', image: '', created_at: '2026-12-01 16:06:00' },
  { id: 3, direction: 'cs', type: 'image', content: '', image: '/uploads/cs/qr.jpg', created_at: '2026-12-01 16:07:00' },
];

global.getApp = () => ({ globalData: {} });
global.wx = {
  getStorageSync: (k) => storage[k] ?? null,
  setStorageSync: (k, v) => { storage[k] = v; },
  removeStorageSync: (k) => { delete storage[k]; },
  getWindowInfo: () => ({ statusBarHeight: 44 }),
  setNavigationBarTitle() {},
  showToast() {},
  showLoading() {},
  hideLoading() {},
  stopPullDownRefresh() {},
  navigateTo(opts) { navigated.push(opts.url); },
  reLaunch(opts) { navigated.push('reLaunch:' + opts.url); },
  previewImage(opts) { previewed = opts; },
  chooseMedia({ success }) {
    success({ tempFiles: [{ tempFilePath: 'wxfile://tmp/reply-photo.jpg' }] });
  },
  uploadFile({ url, filePath, header, success }) {
    uploads.push({ url, filePath, auth: header && header.Authorization });
    success({ statusCode: 200, data: JSON.stringify({ ok: true, url: '/uploads/cs/uploaded-1.jpg' }) });
  },
  request({ url, method, data, header, success }) {
    const p = url.replace(/^https?:\/\/[^/]+/, '');
    if (method === 'POST') posts.push({ path: p, data, auth: header && header.Authorization });
    if (p === '/api/auth/admin-login') {
      return success({ statusCode: 200, data: { ok: true, token: 'admin-jwt-1', user: { id: 1, nickname: 'dialling', role: 'admin' } } });
    }
    if (p === '/api/admin/stats') {
      return success({ statusCode: 200, data: { ok: true, stats: { total: 1395, pending: 2, unpaid: 1, completed: 805, total_users: 2598, runners: 486 } } });
    }
    if (p === '/api/admin/runners') {
      return success({ statusCode: 200, data: { ok: true, list: [{ id: 88, nickname: '小王', runner_status: 'pending', campus: 'SIP', phone: '13800000001', real_name: '王明', student_no: '2200001', verify_mode: 'info', photo: '/uploads/sid/88.jpg' }] } });
    }
    if (p === '/api/admin/addresses') {
      return success({ statusCode: 200, data: { ok: true, list: [{ id: 5, owner_nick: '小李', name: '我的宿舍', area: '文缘', address: 'D04 1218', locker: '丰食汇KFC', phone: '13900000002', created_at: '2026-12-01 10:00:00' }] } });
    }
    if (p.startsWith('/api/admin/reports')) {
      return success({ statusCode: 200, data: { ok: true, list: [{ id: 9, reason: '未收到货', order_no: 'XJ100', reporter: { nickname: '小张' }, holds_settlement: true, created_at: '2026-12-01 15:00:00' }] } });
    }
    if (p.startsWith('/api/admin/cs/conversations')) {
      return success({ statusCode: 200, data: { ok: true, unread_total: 2, list: [{ user_id: 1465, nickname: '微信用户1985', unread: 2, last_text: '', last_type: 'image', last_at: '2026-12-01 16:07:00' }] } });
    }
    if (p.startsWith('/api/admin/cs/messages')) {
      return success({ statusCode: 200, data: { ok: true, user: { id: 1465, nickname: '微信用户1985' }, list: csMessages.slice() } });
    }
    if (p === '/api/admin/cs/reply') {
      csMessages.push({
        id: csMessages.length + 1,
        direction: 'cs',
        type: data.image ? 'image' : 'text',
        content: data.content || '',
        image: data.image || '',
        created_at: '2026-12-01 16:40:00',
      });
      return success({ statusCode: 200, data: { ok: true } });
    }
    if (p === '/api/admin/cs/broadcast') {
      return success({ statusCode: 200, data: { ok: true, users: 2598 } });
    }
    if (p.startsWith('/api/admin/orders')) {
      return success({ statusCode: 200, data: { ok: true, list: [{ id: 1395, order_no: 'XJ1395', title: '快递代取', type: 'express', status: 'accepted', payment_status: 'paid', reward: 300, pickup_location: '翰林妈妈驿站', delivery_location: 'D04 1218', images: ['/uploads/orders/1395.jpg'], delivery_photo: '/uploads/proofs/1395.jpg', publisher: { id: 7, nickname: 'di' }, acceptor: { id: 10, nickname: 'ALIS', phone: '13800001111' }, created_at: '2026-12-01 11:54:48' }] } });
    }
    if (p.startsWith('/api/admin/users')) {
      return success({ statusCode: 200, data: { ok: true, list: [{ id: 88, nickname: '小王', role: 'student', runner_status: 'pending', campus: 'SIP', phone: '13800000001', student_id_photo: '/uploads/sid/88.jpg', published: 2, accepted: 0, completed: 0, created_at: '2026-11-25 12:00:00' }] } });
    }
    return success({ statusCode: 200, data: { ok: true, list: [] } });
  },
};

const captured = {};
function loadPage(relPath) {
  let cfg = null;
  global.Page = (c) => { cfg = c; };
  require(path.join(__dirname, '..', relPath));
  captured[relPath] = cfg;
  return cfg;
}
function makeInst(cfg) {
  return {
    ...cfg,
    data: JSON.parse(JSON.stringify(cfg.data || {})),
    setData(patch) { Object.assign(this.data, patch); },
  };
}
function assertTemplateHandlers(pageRel, cfg) {
  const wxmlPath = path.join(__dirname, '..', pageRel.replace(/\.js$/, '.wxml'));
  const wxml = fs.readFileSync(wxmlPath, 'utf8');
  const re = /\b(?:bind|catch)(?:tap|input|confirm|change)="([^"]+)"/g;
  let m;
  while ((m = re.exec(wxml))) {
    assert.equal(typeof cfg[m[1]], 'function', `${pageRel} missing template handler "${m[1]}"`);
  }
}

const config = require('../utils/config');
const indexCfg = loadPage('pages/admin/index.js');
const csCfg = loadPage('pages/admin/cs-chat/cs-chat.js');
const ordersCfg = loadPage('pages/admin/orders/orders.js');
const usersCfg = loadPage('pages/admin/users/users.js');

assertTemplateHandlers('pages/admin/index.js', indexCfg);
assertTemplateHandlers('pages/admin/cs-chat/cs-chat.js', csCfg);
assertTemplateHandlers('pages/admin/orders/orders.js', ordersCfg);
assertTemplateHandlers('pages/admin/users/users.js', usersCfg);

const flush = () => new Promise((r) => setTimeout(r, 20));

(async () => {
  // 1. Admin index login (isolated from student session) & dashboard load
  const idx = makeInst(indexCfg);
  idx.onLoad();
  idx.onShow();
  assert.equal(idx.data.isAdmin, false, 'normal student is gated by inline admin login');
  idx.onLoginField({ currentTarget: { dataset: { field: 'loginUsername' } }, detail: { value: 'dialling' } });
  idx.onLoginField({ currentTarget: { dataset: { field: 'loginPassword' } }, detail: { value: 'secret' } });
  await idx.doLogin();
  await flush();
  assert.equal(idx.data.isAdmin, true, 'admin login succeeds');
  assert.equal(storage.token, 'student-token-untouched', 'student token is NOT overwritten by admin login');
  assert.equal(idx.data.cards.length, 6);
  assert.equal(idx.data.cards[0].value, 1395);
  assert.equal(idx.data.runners[0].photo, config.baseUrl + '/uploads/sid/88.jpg', 'runner photo resolves to full URL');
  assert.equal(idx.data.csList[0].last_text, '[图片]', 'image-only last message shows [图片]');
  assert.equal(idx.data.csUnread, 2);
  assert.equal(idx.data.reports.length, 1);

  // Tapping CS item opens cs-chat page
  idx.openCsChat({ currentTarget: { dataset: { id: 1465, nick: '微信用户1985' } } });
  assert.equal(navigated.at(-1), '/pages/admin/cs-chat/cs-chat?user_id=1465&nick=%E5%BE%AE%E4%BF%A1%E7%94%A8%E6%88%B71985');

  // Broadcast pick image
  idx.bcPickImage();
  await flush();
  assert.equal(idx.data.bcImage, '/uploads/cs/uploaded-1.jpg');
  assert.equal(idx.data.bcImageUrl, config.baseUrl + '/uploads/cs/uploaded-1.jpg');

  // 2. cs-chat page: load, render images, preview, send text & send image
  const cs = makeInst(csCfg);
  cs.onLoad({ user_id: '1465', nick: encodeURIComponent('微信用户1985') });
  await flush();
  assert.equal(cs.data.isAdmin, true);
  assert.equal(cs.data.messages.length, 3);
  assert.equal(cs.data.messages[0].mine, false);
  assert.equal(cs.data.messages[0].imageUrl, config.baseUrl + '/uploads/cs/u1.jpg');
  assert.equal(cs.data.messages[1].mine, true, 'direction=admin renders on right (mine)');
  assert.equal(cs.data.messages[2].mine, true, 'direction=cs renders on right (mine)');
  assert.equal(cs.data.messages[2].imageUrl, config.baseUrl + '/uploads/cs/qr.jpg');

  cs.previewImage({ currentTarget: { dataset: { url: cs.data.messages[0].imageUrl } } });
  assert.deepEqual(previewed.urls, [config.baseUrl + '/uploads/cs/u1.jpg', config.baseUrl + '/uploads/cs/qr.jpg']);

  cs.onInput({ detail: { value: '收到，马上核实' } });
  cs.send();
  await flush();
  assert.equal(cs.data.input, '');
  assert.equal(cs.data.messages.length, 4);
  assert.equal(posts.some((x) => x.path === '/api/admin/cs/reply' && x.data.user_id === 1465 && x.data.content === '收到，马上核实'), true);

  cs.pickImage();
  await flush();
  assert.equal(uploads.at(-1).filePath, 'wxfile://tmp/reply-photo.jpg');
  assert.equal(uploads.at(-1).auth, 'Bearer admin-jwt-1');
  assert.equal(cs.data.messages.length, 5);
  assert.equal(cs.data.messages[4].imageUrl, config.baseUrl + '/uploads/cs/uploaded-1.jpg');

  // 3. orders page: load + full photo URLs
  const ord = makeInst(ordersCfg);
  ord.onLoad({ status: 'accepted' });
  ord.onShow();
  await flush();
  assert.equal(ord.data.orders.length, 1);
  assert.deepEqual(ord.data.orders[0].allPhotos, [
    config.baseUrl + '/uploads/orders/1395.jpg',
    config.baseUrl + '/uploads/proofs/1395.jpg',
  ]);

  // 4. users page: load + full student ID photo URL
  const usr = makeInst(usersCfg);
  usr.onLoad({ role: 'runner' });
  usr.onShow();
  await flush();
  assert.equal(usr.data.users.length, 1);
  assert.equal(usr.data.users[0].photoUrl, config.baseUrl + '/uploads/sid/88.jpg');

  console.log('Original XP mobile admin (index, cs-chat, orders, users) passed all checks');
})().catch((e) => { console.error(e); process.exit(1); });
