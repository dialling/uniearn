const assert = require('node:assert/strict');

(async () => {
  const scrollCalls = [];
  let previewArgs = null;
  let def = null;
  global.Page = (d) => { def = d; };
  global.getApp = () => ({ globalData: {} });
  global.wx = {
    getStorageSync: () => null,
    setStorageSync: () => {},
    setNavigationBarTitle: () => {},
    nextTick: (fn) => fn(),
    pageScrollTo: (opts) => scrollCalls.push(opts),
    previewImage: (opts) => { previewArgs = opts; },
    showToast: () => {},
  };

  const store = require('../utils/store');
  const orders = require('../utils/orders');
  const oldSupport = orders.support;
  const oldBind = orders.bind;
  const oldUnbind = orders.unbind;
  const oldAct = orders.act;

  const now = Date.now();
  const yesterday = now - 26 * 3600 * 1000;
  store.update((s) => {
    s.language = 'zh';
    s.supportTickets = [{
      id: 'cs',
      orderId: null,
      messages: [
        { id: 1, text: '历史消息', at: yesterday, mine: true },
        { id: 2, photo: 'https://pararouter.cn/uploads/cs/qr.jpg', at: now - 60000, mine: false },
        { id: 3, text: '最新回复', at: now, mine: false },
      ],
    }];
  });

  orders.bind = () => {};
  orders.unbind = () => {};
  orders.support = async () => store.get().supportTickets[0].messages;
  orders.act = async (action, payload) => {
    if (action === 'supportMessage') {
      store.update((s) => {
        s.supportTickets[0].messages.push({ id: 4, text: payload.text, at: Date.now(), mine: true });
      });
    }
    return { ok: true };
  };

  delete require.cache[require.resolve('../pages/support-chat/index')];
  require('../pages/support-chat/index');
  const p = {
    ...def,
    data: structuredClone(def.data),
    setData(patch, cb) { Object.assign(this.data, patch); if (cb) cb(); },
  };

  p.onLoad({});
  p.onShow();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(p.data.messages.length, 3);
  assert.equal(p.data.messages[0].id, '1');
  assert.match(p.data.messages[0].time, /^\d{2}-\d{2} \d{2}:\d{2}$/, 'earlier day shows MM-DD HH:MM');
  assert.match(p.data.messages[2].time, /^\d{2}:\d{2}$/, 'today shows HH:MM');
  assert.ok(scrollCalls.some((c) => c.selector === '#chat-bottom'), 'opening support-chat scrolls to #chat-bottom');

  // Image load re-scrolls when pinned to bottom
  const beforeImg = scrollCalls.length;
  p.onPhotoLoad();
  assert.ok(scrollCalls.length > beforeImg, 'photo load re-scrolls when at bottom');

  // Preview passes all chat photos
  p.previewPhoto({ currentTarget: { dataset: { photo: 'https://pararouter.cn/uploads/cs/qr.jpg' } } });
  assert.deepEqual(previewArgs.urls, ['https://pararouter.cn/uploads/cs/qr.jpg']);

  // Sending a new message scrolls to bottom
  const beforeSend = scrollCalls.length;
  p.input({ detail: { value: '好的收到' } });
  await p.send();
  assert.equal(p.data.messages.length, 4);
  assert.ok(scrollCalls.length > beforeSend, 'sending message scrolls to #chat-bottom');

  // When scrolled up, jumpBottom resets to bottom
  p._atBottom = false;
  p.setData({ showJumpBottom: true });
  p.jumpBottom();
  assert.equal(p.data.showJumpBottom, false);
  assert.equal(p._atBottom, true);

  p.onUnload();
  orders.support = oldSupport;
  orders.bind = oldBind;
  orders.unbind = oldUnbind;
  orders.act = oldAct;

  console.log('Support chat scroll-to-bottom, date formatting, photo load re-scroll and jump-latest passed.');
})().catch((e) => { console.error(e); process.exitCode = 1; });
