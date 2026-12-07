const assert = require('node:assert/strict');

function setupEnv() {
  const storage = {};
  const nav = { reLaunch: [], navigateTo: [], redirectTo: [], navigateBack: [] };
  const toasts = [];
  global.wx = {
    getStorageSync: (k) => (Object.prototype.hasOwnProperty.call(storage, k) ? storage[k] : ''),
    setStorageSync: (k, v) => { storage[k] = v; },
    removeStorageSync: (k) => { delete storage[k]; },
    showToast: (o) => toasts.push(o),
    showModal: () => {},
    showActionSheet: () => {},
    setNavigationBarTitle: () => {},
    stopPullDownRefresh: () => {},
    reLaunch: (o) => nav.reLaunch.push(o),
    navigateTo: (o) => nav.navigateTo.push(o),
    redirectTo: (o) => nav.redirectTo.push(o),
    navigateBack: (o) => nav.navigateBack.push(o),
    getSystemInfoSync: () => ({ platform: 'ios', windowHeight: 800 }),
  };
  let lastDef = null;
  global.Page = (def) => { lastDef = def; };
  function loadPage(relPath) {
    const resolved = require.resolve('../' + relPath);
    delete require.cache[resolved];
    lastDef = null;
    require(resolved);
    const p = {
      ...lastDef,
      data: structuredClone(lastDef.data),
      setData(patch) {
        for (const [k, v] of Object.entries(patch || {})) {
          if (k.includes('.')) {
            const parts = k.split('.');
            let cur = this.data;
            for (let i = 0; i < parts.length - 1; i++) cur = cur[parts[i]] = cur[parts[i]] || {};
            cur[parts[parts.length - 1]] = v;
          } else {
            this.data[k] = v;
          }
        }
      },
    };
    return p;
  }
  return { storage, nav, toasts, loadPage };
}

(async () => {
  const { nav, loadPage } = setupEnv();
  const store = require('../utils/store');
  const onboarding = require('../utils/onboarding');
  const account = require('../utils/account');
  const orders = require('../utils/orders');
  store.reset();

  // 1. Campus selection page: Taicang is enabled and selectable
  store.update((s) => {
    s.profile.onboarded = true;
    s.profile.loggedOut = false;
    s.profile.universityId = 'xjtlu';
    s.profile.campusId = 'sip';
  });
  const savedCalls = [];
  const origAccountCall = account.call;
  const origOrdersSync = orders.sync;
  account.call = async (act, extra) => {
    savedCalls.push({ act, extra });
    if (act === 'selectCampus') {
      store.update((s) => {
        s.profile.universityId = extra.universityId;
        s.profile.campusId = extra.campusId;
      });
    }
    return { account: { profile: store.get().profile } };
  };
  orders.sync = async () => ({});
  try {
    const campusPage = loadPage('pages/campus/index');
    await campusPage.onShow();
    assert.equal(campusPage.data.selectedCampus, 'sip');
    campusPage.selectTaicang();
    assert.equal(campusPage.data.selectedCampus, 'taicang');
    assert.equal(campusPage.data.uniSelect, 'xjtlu');
    await campusPage.continueToJobs();
    assert.equal(store.get().profile.campusId, 'taicang');
    assert.equal(onboarding.selected(store.get().profile), true);
    assert.equal(savedCalls.some((c) => c.act === 'selectCampus' && c.extra.campusId === 'taicang'), true);
    assert.equal(nav.reLaunch.at(-1).url, '/pages/jobs/index');
  } finally {
    account.call = origAccountCall;
    orders.sync = origOrdersSync;
  }

  // 2. Saved routes are strictly isolated between SIP and Taicang
  const savedRoutes = require('../utils/saved-routes');
  store.update((s) => {
    s.profile = { ...s.profile, accountId: 'u1', campusId: 'sip' };
    s.routes = [];
  });
  savedRoutes.save({ name: 'SIP dorm', destinationType: 'dorm', station: 'North gate', dorm: 'D01', room: '402', owner: 'Alice', phone: '13800138000' });
  assert.equal(savedRoutes.list().length, 1);
  assert.equal(savedRoutes.list()[0].campusId, 'sip');

  store.update((s) => { s.profile.campusId = 'taicang'; });
  assert.equal(savedRoutes.list().length, 0, 'SIP routes must not appear in Taicang');
  savedRoutes.save({ name: 'TC dorm', destinationType: 'dorm', station: 'Taicang Gate', dorm: 'TC-1号楼', room: '305', owner: 'Alice', phone: '13800138000' });
  assert.equal(savedRoutes.list().length, 1);
  assert.equal(savedRoutes.list()[0].campusId, 'taicang');
  assert.equal(savedRoutes.list()[0].dorm, 'TC-1号楼');

  store.update((s) => { s.profile.campusId = 'sip'; });
  assert.equal(savedRoutes.list().length, 1, 'Taicang routes must not appear in SIP');
  assert.equal(savedRoutes.list()[0].dorm, 'D01');

  // 3. Takeaway lockers: Taicang uses its own 9 configured lockers + "other", never SIP lockers
  const lockers = require('../utils/takeaway-lockers');
  store.update((s) => { s.profile.campusId = 'sip'; });
  const sipLockers = lockers.options({ dorm: 'D01' }, 'zh');
  assert.equal(sipLockers.manual, false);
  assert.ok(sipLockers.items.length > 0);
  assert.equal(sipLockers.items.some((x) => String(x.value || '').includes('太仓')), false, 'Taicang lockers must not appear in SIP');

  store.update((s) => { s.profile.campusId = 'taicang'; });
  const tcLockers = lockers.options({ dorm: 'TC-1号楼' }, 'zh');
  assert.equal(tcLockers.group, 'taicang');
  assert.equal(tcLockers.manual, false);
  assert.deepEqual(tcLockers.items.map((x) => x.value), [
    '西交利物浦太仓校区A栋东门门口美团外卖柜',
    '西交利物浦太仓校区D栋图书馆门口美团外卖柜',
    '西交利物浦太仓校区E栋门口美团外卖柜',
    '西交利物浦太仓校区G栋门口美团外卖柜',
    '西交利物浦太仓校区行政楼H栋门口美团外卖柜',
    '太仓青草巷广场1号楼',
    '太仓青草巷广场2号楼',
    '太仓青草巷广场3号楼',
    '太仓青草巷广场4号楼',
    '',
  ]);
  assert.equal(tcLockers.items.at(-1).id, 'other');
  assert.equal(lockers.label('西交利物浦太仓校区D栋图书馆门口美团外卖柜', 'en'), 'Taicang Campus Building D Library Meituan locker');
  assert.equal(lockers.label('太仓青草巷广场1号楼', 'en'), 'Taicang Qingcaoxiang Plaza Building 1');

  // 4. Address form & Start a trip in Taicang show buildings 1-7 (1号楼–7号楼 / Building 1–7) and never SIP dorms
  const addrAdd = loadPage('pages/address-add/index');
  addrAdd.onLoad({});
  addrAdd.onShow();
  assert.deepEqual(addrAdd.data.buildings, ['1号楼', '2号楼', '3号楼', '4号楼', '5号楼', '6号楼', '7号楼']);
  assert.equal(addrAdd.data.form.area, 0, 'single Taicang dorm area is auto-selected');
  assert.equal(addrAdd.data.buildings.includes('D01'), false, 'SIP dorms must not show in Taicang');

  store.update((s) => { s.language = 'en'; });
  const tripStart = loadPage('pages/trip-start/index');
  tripStart.onLoad({ category: 'takeout' });
  assert.equal(tripStart.data.destinationType, 'dorm', 'Start a trip allows Dorm in Taicang');
  assert.deepEqual(tripStart.data.buildingCodes, ['1号楼', '2号楼', '3号楼', '4号楼', '5号楼', '6号楼', '7号楼']);
  assert.deepEqual(tripStart.data.buildingChips.map((c) => c.label), ['Building 1', 'Building 2', 'Building 3', 'Building 4', 'Building 5', 'Building 6', 'Building 7']);
  tripStart.destinationTypeChoice({ currentTarget: { dataset: { value: 'place' } } });
  assert.equal(tripStart.data.destinationType, 'place');
  tripStart.destinationTypeChoice({ currentTarget: { dataset: { value: 'dorm' } } });
  assert.equal(tripStart.data.destinationType, 'dorm', 'Can switch back from Other place to Dorm in Taicang');
  tripStart.stationChoice({ currentTarget: { dataset: { index: 0 } } });
  tripStart.stationChoice({ currentTarget: { dataset: { index: 1 } } });
  assert.equal(tripStart.data.stationPickCount, 2);
  tripStart.changeCategory({ currentTarget: { dataset: { value: 'parcel' } } });
  assert.equal(tripStart.data.stationPickCount, 0, 'Switching category resets stationPickCount');
  store.update((s) => { s.language = 'zh'; });

  // 5. Parcel create page in Taicang uses Taicang parcel stations, never SIP stations
  const createPage = loadPage('pages/create/index');
  createPage.onLoad({ mode: 'request', category: 'parcel' });
  createPage.sizeCount({ currentTarget: { dataset: { size: 'small', delta: 1 } } });
  assert.deepEqual(createPage.data.stationList, ['菜鸟驿站(太仓青草巷广场二十一号店)'], 'Taicang parcel stations include Qingcaoxiang Plaza No. 21 Cainiao and never SIP stations');
  assert.equal(createPage.data.stationList.includes('翰林妈妈驿站'), false, 'SIP parcel stations must not show in Taicang');
  assert.equal(require('../utils/route-label').place('菜鸟驿站(太仓青草巷广场二十一号店)', 'en'), 'Cainiao Station (Taicang Qingcaoxiang Plaza No. 21)');

  // 5b. Night market section is hidden in Taicang (order-filters, takeaway, create, requests) and kept in SIP
  // 5c. Minimum price is ¥2 in Taicang (takeaway, parcel small, task) and stays ¥3 in SIP
  const orderFilters = require('../utils/order-filters');
  const tc = require('../utils/taicang-campus');
  store.update((s) => { s.profile.campusId = 'sip'; });
  assert.equal(tc.minPrice(), 3, 'SIP minPrice stays ¥3');
  assert.equal(orderFilters.tabs().typeTabs.some((t) => t.key === 'night'), true, 'SIP keeps night market filter');
  const sipTakeaway = loadPage('pages/takeaway/index');
  sipTakeaway.onLoad({});
  assert.equal(sipTakeaway.data.minPrice, 3);
  assert.equal(sipTakeaway.data.price, 3, 'SIP takeaway defaults to ¥3');
  sipTakeaway.changePrice({ currentTarget: { dataset: { delta: -1 } } });
  assert.equal(sipTakeaway.data.price, 3, 'SIP takeaway cannot go below ¥3');
  sipTakeaway.onLoad({ night: '1' });
  assert.equal(sipTakeaway.data.nightEnabled, true);
  assert.equal(sipTakeaway.data.night, true);
  const sipTask = loadPage('pages/task-post/index');
  sipTask.onLoad({});
  assert.equal(sipTask.data.minPrice, 3);
  assert.equal(sipTask.data.price, 3);
  sipTask.priceInput({ detail: { value: '2' } });
  assert.equal(sipTask.data.validPrice, false, 'SIP task rejects ¥2');
  const sipCreate = loadPage('pages/create/index');
  sipCreate.onLoad({ mode: 'request', category: 'parcel' });
  assert.equal(sipCreate.data.sizeOptions[0].price, 3, 'SIP small parcel stays ¥3');

  store.update((s) => { s.profile.campusId = 'taicang'; });
  assert.equal(tc.minPrice(), 2, 'Taicang minPrice is ¥2');
  assert.equal(orderFilters.tabs().typeTabs.some((t) => t.key === 'night'), false, 'Taicang hides night market filter');
  assert.equal(orderFilters.normalize({ typeFilter: 'night' }).typeFilter, '', 'Taicang clears night typeFilter');
  const tcTakeaway = loadPage('pages/takeaway/index');
  tcTakeaway.onLoad({ night: '1' });
  assert.equal(tcTakeaway.data.nightEnabled, false);
  assert.equal(tcTakeaway.data.night, false, 'Taicang blocks night=1 on takeaway page');
  assert.equal(tcTakeaway.data.minPrice, 2);
  assert.equal(tcTakeaway.data.price, 2, 'Taicang takeaway defaults to ¥2');
  assert.equal(tcTakeaway.data.total, '2.00');
  tcTakeaway.changePrice({ currentTarget: { dataset: { delta: -1 } } });
  assert.equal(tcTakeaway.data.price, 2, 'Taicang takeaway cannot go below ¥2');
  tcTakeaway.changePrice({ currentTarget: { dataset: { delta: 1 } } });
  assert.equal(tcTakeaway.data.price, 3);
  tcTakeaway.changePrice({ currentTarget: { dataset: { delta: -1 } } });
  assert.equal(tcTakeaway.data.price, 2, 'Taicang takeaway can step back down to ¥2');
  tcTakeaway.setNight({ currentTarget: { dataset: { night: '1' } } });
  assert.equal(tcTakeaway.data.night, false, 'Taicang ignores switching to night tab');
  const tcTask = loadPage('pages/task-post/index');
  tcTask.onLoad({});
  assert.equal(tcTask.data.minPrice, 2);
  assert.equal(tcTask.data.price, 2, 'Taicang task defaults to ¥2');
  assert.equal(tcTask.data.validPrice, true, 'Taicang task accepts ¥2');
  tcTask.priceInput({ detail: { value: '1.5' } });
  assert.equal(tcTask.data.validPrice, false, 'Taicang task rejects below ¥2');
  tcTask.priceInput({ detail: { value: '2' } });
  assert.equal(tcTask.data.validPrice, true);
  const tcCreate = loadPage('pages/create/index');
  tcCreate.onLoad({ mode: 'request', category: 'parcel' });
  assert.equal(tcCreate.data.nightEnabled, false, 'Taicang hides night tab on parcel create page');
  assert.equal(tcCreate.data.sizeOptions[0].price, 2, 'Taicang small parcel is ¥2');
  tcCreate.sizeCount({ currentTarget: { dataset: { size: 'small', delta: 1 } } });
  assert.equal(tcCreate.data.total, '2.00', '1 small parcel in Taicang totals ¥2.00');
  const tcRequests = loadPage('pages/requests/index');
  tcRequests.refresh();
  assert.equal(tcRequests.data.nightEnabled, false, 'Taicang hides night entry on empty requests page');

  // 6. xp-orders passes campus=taicang on create, hall, mine, loadTrips, accept, and preserves server campus
  const api = require('../utils/api');
  const util = require('../utils/util');
  util.setAuth('tok-tc', { id: 9, nickname: 'TC Student', campus: 'taicang' });
  store.update((s) => { s.profile = { ...s.profile, accountId: '9', campusId: 'taicang' }; });
  const xpOrders = require('../utils/xp-orders');
  const getUrls = [];
  const postCalls = [];
  const origGet = api.get;
  const origPost = api.post;
  api.get = async (url) => {
    getUrls.push(url);
    if (url.startsWith('/api/orders/mine')) {
      return {
        ok: true,
        published: [{ id: 88, campus: 'taicang', type: 'food', title: '外卖代取', pickup_location: '西交利物浦太仓校区D栋图书馆门口美团外卖柜', delivery_location: '1号楼 1009', destination_type: '', reward: 300, status: 'pending', payment_status: 'paid', publisher_id: 9 }],
        accepted: [],
      };
    }
    if (url.startsWith('/api/trips')) {
      return {
        ok: true,
        mine: [],
        offers: [],
        public_trips: [{ id: 12, campus: 'taicang', category: 'takeout', station: '太仓东门外卖柜', destination_type: 'place', delivery_address: '太仓图书馆', capacity: 3, remaining: 3, phase: 'collect', join_until: Date.now() + 600000 }],
      };
    }
    return { ok: true, list: [] };
  };
  api.post = async (url, body) => {
    postCalls.push({ url, body });
    if (url === '/api/orders') return { ok: true, order: { id: 89, campus: 'taicang', type: 'food', title: '外卖代取', pickup_location: '太仓东门', delivery_location: 'TC-1号楼 305', reward: 300, status: 'pending', payment_status: 'paid', publisher_id: 9 } };
    if (url === '/api/trips') return { ok: true, id: 13 };
    return { ok: true, order: { id: 88, campus: 'taicang' } };
  };
  try {
    await xpOrders.hall();
    assert.ok(getUrls.some((u) => u.includes('/api/orders?status=pending&campus=taicang')), 'hall() must query pending with campus=taicang');
    assert.ok(getUrls.some((u) => u === '/api/orders?status=completed&limit=200'), 'hall() must query combined completed orders across all campuses');
    // 2026-12-07: the hall also lists the other campus's open ONLINE tasks (e.g. Gym coupon bookings), and nothing else from it
    {
      const g0 = api.get, job = (id, extra) => ({ id, campus: 'sip', type: 'other', status: 'pending', payment_status: 'paid', price_cents: 300, publisher_id: 5, ...extra });
      api.get = async (u) => (u === '/api/orders?status=pending&campus=sip'
        ? { ok: true, list: [job(701, { task_mode: 'online', title: 'Gym coupon · Badminton · SIP · Fri 11 Dec 16:00–17:00' }), job(702, { task_mode: 'offline', title: 'Carry a box upstairs' }), job(703, { type: 'food', title: '外卖代取' })] }
        : g0(u));
      const ids = (await xpOrders.hall()).map((r) => r.id);
      api.get = g0;
      assert.ok(ids.includes('xp-701'), 'Taicang hall shows the SIP Gym coupon booking (online)');
      assert.ok(!ids.includes('xp-702') && !ids.includes('xp-703'), 'other SIP jobs stay in SIP');
    }
    const myRows = await xpOrders.mine();
    assert.ok(getUrls.some((u) => u === '/api/orders/mine?campus=taicang'), 'mine() must query campus=taicang');
    // Switching to SIP also sends campus=sip on mine()
    store.update((s) => { s.profile.campusId = 'sip'; });
    await xpOrders.mine();
    assert.ok(getUrls.some((u) => u === '/api/orders/mine?campus=sip'), 'mine() must query campus=sip when in SIP');
    store.update((s) => { s.profile.campusId = 'taicang'; });
    assert.equal(myRows[0].campusId, 'taicang');
    assert.equal(myRows[0].destinationType, 'dorm', 'Taicang 1号楼 must parse as dorm, not place');
    assert.equal(myRows[0].dorm, '1号楼');
    assert.equal(myRows[0].room, '1009');
    assert.equal(myRows[0].area, 'tc-dorm');
    await xpOrders.loadTrips();
    assert.ok(getUrls.some((u) => u.startsWith('/api/trips?campus=taicang')), 'loadTrips() must query campus=taicang');
    assert.equal(store.get().openTrips[0].campusId, 'taicang');
    await xpOrders.act('create', { data: { category: 'takeout', destinationType: 'dorm', pickupPoint: '西交利物浦太仓校区D栋图书馆门口美团外卖柜', dorm: '1号楼', room: '1009', phone: '13800138000', price: 2, bags: 1 } });
    const createPost = postCalls.find((c) => c.url === '/api/orders');
    assert.equal(createPost.body.campus, 'taicang');
    assert.equal(createPost.body.destination_type, 'dorm');
    assert.equal(createPost.body.unit_reward_cents, 200, 'Taicang takeaway sends unit_reward_cents=200 for ¥2');
    await xpOrders.act('create', { data: { category: 'task', taskMode: 'offline', title: '太仓线下帮忙测试任务', phone: '13800138000', price: 2 } });
    const taskPost = postCalls.filter((c) => c.url === '/api/orders')[1];
    assert.equal(taskPost.body.unit_reward_cents, 200, 'Taicang task sends unit_reward_cents=200 for ¥2');
    await xpOrders.act('accept', { id: 'xp-88' });
    const acceptPost = postCalls.find((c) => c.url === '/api/orders/88/accept');
    assert.equal(acceptPost.body.campus, 'taicang');
    // Verify Jobs hall card renders Building 1 (EN) / 1号楼 (ZH), never "Other address · visible after acceptance"
    store.update((s) => { s.language = 'en'; s.requests = myRows; s.publicJobs = myRows; });
    const jobsPage = loadPage('pages/jobs/index');
    jobsPage.refresh();
    assert.ok(jobsPage.data.cards[0].destinationLabel.includes('Building 1'), 'EN Taicang dorm card should show Building 1, got: ' + jobsPage.data.cards[0].destinationLabel);
    assert.equal(jobsPage.data.cards[0].destinationLabel.includes('Other address'), false);

    // 6b. Jobs hall: Open & In-progress strictly isolate campus (unless online task), while Done combines all campuses
    const now = Date.now();
    const mixedJobs = [
      { id: 'xp-s-open', campusId: 'sip', category: 'takeout', status: 'waiting', station: 'Takeaway pickup', pickupPoint: '文荟广场', dorm: 'D01', room: '101', reward: 3, createdAt: now },
      { id: 'xp-tc-open', campusId: 'taicang', category: 'takeout', status: 'waiting', station: 'Takeaway pickup', pickupPoint: '西交利物浦太仓校区D栋图书馆门口美团外卖柜', dorm: '1号楼', room: '1009', reward: 3, createdAt: now },
      { id: 'xp-tc-prog', campusId: 'taicang', category: 'takeout', status: 'collected', isRunner: true, station: 'Takeaway pickup', pickupPoint: '西交利物浦太仓校区D栋图书馆门口美团外卖柜', dorm: '1号楼', room: '1009', reward: 3, createdAt: now, takenAt: now },
      { id: 'xp-tc-online', campusId: 'taicang', category: 'task', taskMode: 'online', title: 'Online proofreading', status: 'waiting', reward: 5, createdAt: now },
      { id: 'xp-s-done', campusId: 'sip', category: 'parcel', status: 'confirmed', station: 'Hanlin Mama Station', dorm: 'D02', room: '202', reward: 3, createdAt: now - 5000, deliveredAt: now - 2000, confirmedAt: now - 1000 },
      { id: 'xp-tc-done', campusId: 'taicang', category: 'takeout', status: 'confirmed', station: 'Takeaway pickup', pickupPoint: '太仓青草巷广场1栋', dorm: '1号楼', room: '942', reward: 3, createdAt: now - 4000, deliveredAt: now - 1500, confirmedAt: now - 500 },
    ];
    store.update((s) => { s.profile.campusId = 'sip'; s.publicJobs = mixedJobs; s.requests = [mixedJobs[2]]; });
    const sipHall = loadPage('pages/jobs/index');
    sipHall.refresh();
    const sipOpenIds = sipHall.data.cards.flatMap((c) => c.ids);
    assert.ok(sipOpenIds.includes('xp-s-open'), 'SIP hall shows SIP open order');
    assert.ok(sipOpenIds.includes('xp-tc-online'), 'SIP hall shows Taicang online task');
    assert.equal(sipOpenIds.includes('xp-tc-open'), false, 'SIP hall must NOT show Taicang offline open order');
    assert.equal(sipOpenIds.includes('xp-tc-prog'), false, 'SIP hall must NOT show Taicang in-progress order even if runner');
    assert.equal(sipHall.data.doneCount, 2, 'SIP Done tab combines SIP + Taicang completed orders');
    sipHall.handleTab({ currentTarget: { dataset: { value: 'done' } } });
    const sipDoneIds = sipHall.data.cards.flatMap((c) => c.ids);
    assert.ok(sipDoneIds.includes('xp-s-done') && sipDoneIds.includes('xp-tc-done'), 'SIP Done cards include both SIP and Taicang completed orders');

    store.update((s) => { s.profile.campusId = 'taicang'; s.publicJobs = mixedJobs; s.requests = [mixedJobs[2]]; });
    const tcHall = loadPage('pages/jobs/index');
    tcHall.refresh();
    const tcOpenIds = tcHall.data.cards.flatMap((c) => c.ids);
    assert.ok(tcOpenIds.includes('xp-tc-open') && tcOpenIds.includes('xp-tc-prog') && tcOpenIds.includes('xp-tc-online'), 'Taicang hall shows Taicang open/in-progress and online task');
    assert.equal(tcOpenIds.includes('xp-s-open'), false, 'Taicang hall must NOT show SIP open order');
    assert.equal(tcHall.data.doneCount, 2, 'Taicang Done tab combines SIP + Taicang completed orders');
    const pubDetail = loadPage('pages/public-job/index');
    pubDetail.onLoad({ id: 'xp-s-done' });
    pubDetail.refresh();
    assert.ok(pubDetail.data.job && pubDetail.data.job.id === 'xp-s-done', 'Taicang user can open SIP completed order detail from combined Done tab');
    store.update((s) => { s.language = 'zh'; });
  } finally {
    api.get = origGet;
    api.post = origPost;
  }

  // 7. Mobile Admin Orders page supports campus filter and labels SIP vs Taicang
  const adminApi = require('../pages/admin/lib/api');
  const origAdminGet = adminApi.get;
  let capturedAdminParams = null;
  adminApi.get = async (url, params) => {
    capturedAdminParams = params;
    return {
      ok: true,
      list: [
        { id: 1, order_no: 'O1', campus: 'sip', title: '外卖代取', reward: 300, status: 'pending', payment_status: 'paid', type: 'food' },
        { id: 2, order_no: 'O2', campus: 'taicang', title: '快递代取', reward: 400, status: 'pending', payment_status: 'paid', type: 'express' },
      ],
    };
  };
  try {
    const adminOrders = loadPage('pages/admin/orders/orders');
    adminOrders.onLoad({});
    adminOrders.onShow();
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(adminOrders.data.orders[0].campusText, '园区');
    assert.equal(adminOrders.data.orders[1].campusText, '太仓');
    adminOrders.onCampus({ detail: { value: 2 } });
    await new Promise((r) => setTimeout(r, 20));
    assert.equal(capturedAdminParams.campus, 'taicang');
  } finally {
    adminApi.get = origAdminGet;
  }

  console.log('taicang campus tests passed');
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
