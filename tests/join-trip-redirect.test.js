// Regression test for join-trip redirect race, zombie tripEnded timer, and expired hall trips.
const assert = require('node:assert/strict');

const storage = { token: 'user-token', user: { id: 303, nickname: 'Student', runner_status: 'none' } };
let definition = null;
const navLog = [];
const toasts = [];
let stack = [{ route: 'pages/jobs/index', options: {} }];

global.Page = p => { definition = p; };
global.getApp = () => ({ globalData: {} });
global.getCurrentPages = () => stack;
global.wx = {
  getStorageSync: k => storage[k] ?? null,
  setStorageSync: (k, v) => { storage[k] = v; },
  removeStorageSync: k => { delete storage[k]; },
  showToast: o => { toasts.push(o && o.title); },
  setNavigationBarTitle: () => {},
  navigateTo: o => { navLog.push({ method: 'navigateTo', url: o.url }); if (o.success) o.success({}); },
  redirectTo: o => { navLog.push({ method: 'redirectTo', url: o.url }); if (o.success) o.success({}); },
  reLaunch: o => { navLog.push({ method: 'reLaunch', url: o.url }); if (o.success) o.success({}); },
  navigateBack: o => { navLog.push({ method: 'navigateBack', delta: o.delta }); if (o.success) o.success({}); },
  request({ url, success }) {
    const path = url.replace(/^https?:\/\/[^/]+/, '');
    if (path.startsWith('/api/trips')) return success({ statusCode: 200, data: { ok: true, mine: [], offers: [], public_trips: [] } });
    return success({ statusCode: 200, data: { ok: true, list: [], published: [], accepted: [] } });
  }
};

const store = require('../utils/store');
const orders = require('../utils/orders');

function loadPage(name, opts = {}) {
  delete require.cache[require.resolve('../pages/' + name + '/index')];
  require('../pages/' + name + '/index');
  const p = { ...definition, data: structuredClone(definition.data), setData(patch) { Object.assign(this.data, patch); } };
  if (p.onLoad) p.onLoad(opts);
  return p;
}

(async () => {
  const now = Date.now();
  store.reset();
  store.update(s => {
    s.language = 'zh';
    s.profile = { ...s.profile, accountId: '303', campusId: 'sip', universityId: 'xjtlu', onboarded: true, loggedOut: false };
    s.openTrips = [
      { id: 'xp-trip-expired', category: 'other', routeType: 'other', station: '文星夜市', dorm: 'A05', dorms: ['A05'], capacity: 5, remaining: 5, phase: 'collect', cancelled: false, joinUntil: now - 5000, runnerName: 'ALIS' },
      { id: 'xp-trip-live-other', category: 'other', routeType: 'other', station: '文星夜市', dorm: 'D01', dorms: ['D01'], capacity: 5, remaining: 5, phase: 'collect', cancelled: false, joinUntil: now + 300000, runnerName: 'ALIS' },
      { id: 'xp-trip-live-food', category: 'takeout', routeType: 'takeout', station: '丰食汇KFC外卖柜', dorm: 'D02', dorms: ['D02'], capacity: 5, remaining: 3, phase: 'collect', cancelled: false, joinUntil: now + 300000, runnerName: 'Runner' },
    ];
    s.publicTrips = s.openTrips.slice();
    s.requests = [
      { id: 'xp-1369', campusId: 'sip', category: 'takeout', status: 'taken', isMine: true, isRunner: false, runnerId: 'xp-trip-99', reward: 3, station: '文缘夜市', dorm: 'A05', createdAt: now - 60000 }
    ];
  });

  // 1. Hall filters out expired openTrips, navigates directly to task-post for 'other' trips, and opens request page for own order.
  const jobs = loadPage('jobs');
  jobs.refresh();
  assert.deepEqual(jobs.data.openTrips.map(t => t.id), ['xp-trip-live-other', 'xp-trip-live-food'], 'expired openTrips are hidden in hall');

  navLog.length = 0;
  jobs.joinTrip({ currentTarget: { dataset: { id: 'xp-trip-live-other', mine: false } } });
  assert.equal(navLog.length, 1);
  assert.equal(navLog[0].method, 'navigateTo');
  assert.equal(navLog[0].url, '/pages/task-post/index?tripId=xp-trip-live-other', 'other-category open trip goes straight to task-post');

  navLog.length = 0;
  toasts.length = 0;
  jobs.joinTrip({ currentTarget: { dataset: { id: 'xp-trip-expired', mine: false } } });
  assert.equal(navLog.length, 0, 'expired trip tapped from stale card does not navigate');
  assert.equal(toasts[0], '这个行程已结束');

  navLog.length = 0;
  jobs.completedOrder({ currentTarget: { dataset: { ids: ['xp-1369'] } } });
  assert.equal(navLog.length, 1);
  assert.equal(navLog[0].url, '/pages/request/index?id=xp-1369', 'own taken order opens customer request page, not runner trip page');

  // 2. Join page: once an open 'other' trip redirects to task-post, late viewTrip resolution must NOT trigger tripEnded/reLaunch.
  let resolveView;
  const origViewTrip = orders.viewTrip;
  orders.viewTrip = () => new Promise(r => { resolveView = r; });

  navLog.length = 0;
  toasts.length = 0;
  stack = [{ route: 'pages/jobs/index', options: {} }, { route: 'pages/join/index', options: { id: 'xp-trip-live-other' } }];
  const join1 = loadPage('join', { id: 'xp-trip-live-other' });
  join1.onShow();
  assert.equal(navLog.length, 1);
  assert.equal(navLog[0].method, 'redirectTo');
  assert.equal(navLog[0].url, '/pages/task-post/index?tripId=xp-trip-live-other');
  // Simulate trip expiring right as viewTrip resolves after redirectTo started
  store.update(s => { s.publicTrips = []; s.openTrips = []; });
  resolveView();
  await new Promise(r => setTimeout(r, 30));
  assert.equal(toasts.length, 0, 'no tripEnded toast after task-post redirect');
  assert.equal(navLog.filter(x => x.method === 'reLaunch').length, 0, 'no zombie reLaunch after task-post redirect');
  join1.onUnload();

  // 3. Join page: if tripEnded timer is active and user unloads/leaves the page, timer is cancelled (no late kick-back).
  orders.viewTrip = () => Promise.resolve();
  navLog.length = 0;
  toasts.length = 0;
  store.update(s => {
    s.publicTrips = [{ id: 'xp-trip-expired', category: 'other', routeType: 'other', station: '文星夜市', dorm: 'A05', dorms: ['A05'], capacity: 5, remaining: 5, phase: 'collect', cancelled: false, joinUntil: now - 5000 }];
  });
  const join2 = loadPage('join', { id: 'xp-trip-expired' });
  join2.onShow();
  await new Promise(r => setTimeout(r, 30));
  assert.equal(toasts[0], '这个行程已结束');
  assert.equal(navLog.filter(x => x.method === 'redirectTo').length, 0, 'expired other trip does not flash into task-post');
  join2.onUnload(); // user leaves before 1200ms timer fires
  await new Promise(r => setTimeout(r, 1300));
  assert.equal(navLog.length, 0, 'unloaded join page cancels tripEnded leave timer');

  // 4. Join page: when tripEnded timer fires normally with stack > 1, it navigatesBack smoothly instead of reLaunching.
  navLog.length = 0;
  toasts.length = 0;
  stack = [{ route: 'pages/jobs/index', options: {} }, { route: 'pages/join/index', options: { id: 'xp-trip-expired' } }];
  const join3 = loadPage('join', { id: 'xp-trip-expired' });
  join3.onShow();
  await new Promise(r => setTimeout(r, 1300));
  assert.equal(navLog.length, 1);
  assert.equal(navLog[0].method, 'navigateBack', 'uses navigateBack instead of jarring reLaunch when hall is underneath');
  join3.onUnload();

  orders.viewTrip = origViewTrip;
  console.log('join-trip-redirect.test.js PASS');
})().catch(e => { console.error(e); process.exit(1); });
