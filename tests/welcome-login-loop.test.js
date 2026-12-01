// Regression test: missing/expired token with stale profile.loggedOut=false must NOT
// create a Start-a-trip -> blank Welcome -> reLaunch Jobs redirect loop.
const assert = require('node:assert/strict');

const storage = {};
let definition = null;
const navLog = [];

global.Page = p => { definition = p; };
global.getApp = () => ({ globalData: {} });
global.getCurrentPages = () => [{ route: 'pages/jobs/index', options: {} }, { route: 'pages/trip-start/index', options: {} }];
global.wx = {
  getStorageSync: k => storage[k] ?? null,
  setStorageSync: (k, v) => { storage[k] = v; },
  removeStorageSync: k => { delete storage[k]; },
  setNavigationBarTitle: () => {},
  showToast: () => {},
  navigateTo: o => { navLog.push({ method: 'navigateTo', url: o.url }); if (o.success) o.success({}); },
  redirectTo: o => { navLog.push({ method: 'redirectTo', url: o.url }); if (o.success) o.success({}); },
  reLaunch: o => { navLog.push({ method: 'reLaunch', url: o.url }); if (o.success) o.success({}); },
  request({ success }) {
    return success({ statusCode: 401, data: { ok: false, error: 'UNAUTHORIZED' } });
  },
  login({ fail }) { if (fail) fail({ errMsg: 'login:fail' }); }
};

const store = require('../utils/store');
const account = require('../utils/account');

function loadPage(name, opts = {}) {
  delete require.cache[require.resolve('../pages/' + name + '/index')];
  require('../pages/' + name + '/index');
  const p = { ...definition, data: structuredClone(definition.data), setData(patch) { Object.assign(this.data, patch); } };
  if (p.onLoad) p.onLoad(opts);
  return p;
}

(async () => {
  // 1. Stale profile (loggedOut:false) + missing token -> welcome MUST stay open, NOT blank-skip back to Jobs
  store.reset();
  delete storage.token;
  store.update(s => {
    s.language = 'en';
    s.profile = { ...s.profile, accountId: '42', universityId: 'xjtlu', campusId: 'sip', onboarded: true, loggedOut: false };
    s.agreements = { pickup: true, terms: true };
  });

  navLog.length = 0;
  const welcomeNoToken = loadPage('welcome');
  welcomeNoToken.onShow();
  assert.equal(welcomeNoToken.data.skipping, false, 'welcome must not blank-skip when merge-mode token is missing');
  assert.equal(navLog.length, 0, 'welcome must not reLaunch back to Jobs without a token');

  // 2. trip-start gate with missing token syncs store.profile.loggedOut=true and redirects to welcome cleanly
  navLog.length = 0;
  const tsPage = loadPage('trip-start', { category: 'takeout' });
  tsPage._inactive = false;
  await tsPage.gate();
  assert.equal(store.get().profile.loggedOut, true, 'xp-account.status syncs loggedOut:true when token missing');
  assert.equal(store.get().afterSignIn, '/pages/trip-start/index?category=takeout');
  assert.equal(navLog.length, 1);
  assert.equal(navLog[0].url, '/pages/welcome/index');

  // 3. After gate redirects to welcome, welcome renders login UI instead of bouncing back
  navLog.length = 0;
  const welcomeAfterGate = loadPage('welcome');
  welcomeAfterGate.onShow();
  assert.equal(welcomeAfterGate.data.skipping, false);
  assert.equal(navLog.length, 0);

  // 4. Expired token (401 UNAUTHORIZED) also syncs store.profile.loggedOut=true
  storage.token = 'expired-token';
  store.update(s => { s.profile = { ...s.profile, loggedOut: false }; });
  const r401 = await account.call('status');
  assert.equal(r401.account.loggedOut, true);
  assert.equal(store.get().profile.loggedOut, true, '401 status syncs loggedOut:true in store');

  // 5. Valid token + onboarded + !loggedOut still skips welcome straight to Jobs
  storage.token = 'valid-token';
  store.update(s => {
    s.afterSignIn = '';
    s.profile = { ...s.profile, onboarded: true, loggedOut: false, universityId: 'xjtlu', campusId: 'sip' };
    s.agreements = { pickup: true, terms: true };
  });
  navLog.length = 0;
  const welcomeAuthed = loadPage('welcome');
  assert.equal(welcomeAuthed.data.skipping, true, 'authenticated user with token still skips welcome');
  assert.equal(navLog.length, 1);
  assert.equal(navLog[0].method, 'reLaunch');
  assert.equal(navLog[0].url, '/pages/jobs/index');

  console.log('welcome-login-loop.test.js PASS');
})().catch(e => { console.error(e); process.exit(1); });
