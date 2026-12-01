// Session and helpers for the original XP mobile admin pages.
// Keeps admin token isolated under xp_admin_v1 so logging in/out of admin never breaks the student session.
const config = require('./config');
const KEY = 'xp_admin_v1';
const STATUS_LABEL = { pending: '未接单', accepted: '已接单', picked_up: '配送中', completed: '已送达', cancelled: '已取消' };
const TYPE_LABEL = { food: '外卖代取', express: '快递代取', buy: '代买', other: '其他', night: '夜市代买' };

function session() {
  try { return wx.getStorageSync(KEY) || null; } catch (_) { return null; }
}

function fallbackStudentAdmin() {
  try {
    const appUtil = require('../../../utils/util');
    const u = appUtil.getUser();
    const t = appUtil.getToken();
    if (t && u && u.role === 'admin') return { token: t, user: u };
  } catch (_) {}
  return null;
}

function activeSession() {
  const s = session();
  if (s && s.token && s.user && s.user.role === 'admin') return s;
  return fallbackStudentAdmin();
}

function fullUrl(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (/^(https?:|wxfile:|data:|cloud:|\/assets\/)/i.test(s)) return s;
  return config.baseUrl + (s.startsWith('/') ? s : '/' + s);
}

module.exports = {
  config,
  fullUrl,
  getUser() { const s = activeSession(); return s ? s.user || null : null; },
  getToken() { const s = activeSession(); return s ? s.token || '' : ''; },
  isAdmin() { const s = activeSession(); return !!(s && s.token && s.user && s.user.role === 'admin'); },
  setAuth(token, user) { wx.setStorageSync(KEY, { token, user }); },
  clearAuth() {
    try { wx.removeStorageSync(KEY); } catch (_) {}
    try { wx.removeStorageSync('admin_ok'); } catch (_) {}
  },
  logout() {
    this.clearAuth();
    wx.reLaunch({ url: '/pages/admin/index' });
  },
  pickImage(options, onFiles) {
    const opts = Object.assign({ count: 1, mediaType: ['image'], sizeType: ['compressed'], sourceType: ['album', 'camera'] }, options || {});
    wx.chooseMedia(Object.assign({}, opts, {
      success: (res) => { const files = (res && res.tempFiles) || []; if (files.length && typeof onFiles === 'function') onFiles(files); },
      fail: (err) => {
        const msg = String((err && err.errMsg) || '');
        if (/cancel/i.test(msg)) return;
        wx.showToast({ title: '打开相册失败，请重试', icon: 'none' });
      },
    }));
  },
  money(cents) { return (Number(cents || 0) / 100).toFixed(2); },
  statusLabel(s) { return STATUS_LABEL[s] || s; },
  unpaidLeftText(o, now) {
    const at = Number(o && o.pay_deadline_ms) || 0;
    if (!at) return '';
    const left = at - (now || Date.now());
    if (left <= 0) return '即将自动取消…';
    const min = Math.ceil(left / 60000);
    return min <= 1 ? '不到 1 分钟后自动取消' : min + ' 分钟内不付款将自动取消';
  },
  typeLabel(t) { return TYPE_LABEL[t] || t; },
  typeIcon() { return ''; },
};
