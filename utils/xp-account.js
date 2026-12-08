// Uniearn 的页面通过 account.call('sessionLogin'|'status') 拿账号，
// 合并版把这两步接到西浦跑（XP）的 HTTP 服务：/api/auth/login + token。
const api = require('./api'), util = require('./util'), store = require('./store'), tc = require('./taicang-campus');

function shape(user) {
  const u = user || {};
  const status = u.runner_status === 'approved' ? 'verified' : u.runner_status === 'pending' ? 'pending' : u.runner_status === 'rejected' ? 'rejected' : 'unverified';
  const storedCampus = (store.get() && store.get().profile && store.get().profile.campusId) || 'sip';
  const campusId = tc.normalizeCampusId(u.campus || storedCampus, 'sip');
  const jobsRaw = (u.levels && u.levels.accept && u.levels.accept.count)
    ?? (u.accept_level && u.accept_level.count)
    ?? u.jobs_done
    ?? u.jobsDone;
  return {
    id: String(u.id || ''), accountId: String(u.id || ''),
    profile: {
      name: u.nickname || '',
      displayName: u.nickname || '',
      avatarUrl: u.avatar_url || u.avatarUrl || '',
      phone: u.phone || '',
      dorm: u.dorm || '',
      room: u.dorm_room || '',
      pickup: u.pickup || '',
      ...(jobsRaw !== undefined && jobsRaw !== null ? { jobsDone: Number(jobsRaw) || 0 } : {}),
      campusId,
      universityId: 'xjtlu'
    },
    verification: { status, studentId: u.student_no || '', phoneVerified: !!u.phone },
    runnerRulesAccepted: status === 'verified',
    loggedOut: false
  };
}

async function login(extra = {}) {
  const res = await api.login({ nickname: extra.nickname || '' });
  if (!res || res.ok !== true) throw Error((res && res.message) || '登录失败');
  util.setAuth(res.token, res.user);
  const account = shape(res.user);
  store.update(s => {
    s.profile = {
      ...s.profile,
      name: account.profile.name,
      displayName: account.profile.displayName || s.profile.displayName || '',
      avatarUrl: account.profile.avatarUrl || s.profile.avatarUrl || '',
      phone: account.profile.phone,
      dorm: account.profile.dorm || s.profile.dorm || '',
      room: account.profile.room || s.profile.room || '',
      campusId: (res.user && res.user.campus) ? tc.normalizeCampusId(res.user.campus, 'sip') : (s.profile.campusId || 'sip'),
      ...(account.profile.jobsDone !== undefined ? { jobsDone: account.profile.jobsDone } : {}),
      accountId: account.accountId,
      onboarded: true,
      loggedOut: false,
      studentVerified: account.verification.status === 'verified'
    };
  });
  return { account };
}

async function status() {
  if (!util.getToken()) {
    store.update(s => { if (s.profile && !s.profile.loggedOut) s.profile = { ...s.profile, loggedOut: true }; });
    const account = shape({}); account.loggedOut = true; return { account };
  }
  try {
    const res = await api.get('/api/auth/me');
    const account = shape((res && res.user) || {});
    if (res && res.user) util.setAuth(util.getToken(), res.user);
    store.update(s => {
      s.profile = {
        ...s.profile,
        accountId: account.accountId,
        // The server just confirmed this session, so the user is signed in. Guest browsing on Jobs sets
        // loggedOut:true and trip-start sends logged-out users to the welcome page, so clear it here.
        loggedOut: !res || !res.user ? s.profile.loggedOut : false,
        name: account.profile.name || s.profile.name || '',
        displayName: account.profile.displayName || s.profile.displayName || '',
        avatarUrl: account.profile.avatarUrl || s.profile.avatarUrl || '',
        dorm: account.profile.dorm || s.profile.dorm || '',
        room: account.profile.room || s.profile.room || '',
        campusId: (res && res.user && res.user.campus) ? tc.normalizeCampusId(res.user.campus, 'sip') : (s.profile.campusId || 'sip'),
        ...(account.profile.jobsDone !== undefined ? { jobsDone: account.profile.jobsDone } : {}),
        studentVerified: account.verification.status === 'verified',
        // isRunner 需要两个标记：只写 studentVerified 会让主页一直显示「成为跑手」
        runnerRulesAccepted: !!account.runnerRulesAccepted
      };
    });
    return { account };
  } catch (e) {
    if (e && e.code === 'UNAUTHORIZED') {
      store.update(s => { if (s.profile && !s.profile.loggedOut) s.profile = { ...s.profile, loggedOut: true }; });
      const account = shape({}); account.loggedOut = true; return { account };
    }
    throw e;
  }
}

// ---- 其余 account action 的 REST 映射 ----
async function call(action, extra = {}) {
  const api2 = require('./api');
  switch (action) {
    case 'sessionLogin': case 'wechatLogin': return login(extra);
    case 'status': return status();
    case 'logout':
      require('./util').clearAuth();
      store.update(s => {
        s.profile = { ...s.profile, loggedOut: true };
        s.requests = [];
        s.trips = [];
        if (s.rewards) s.rewards = { ...s.rewards, coupons: [], couponHistory: [] };
      });
      return { account: { ...shape({}), loggedOut: true } };
    case 'saveDisplayName': {
      const displayName = String(extra.displayName || extra.name || '').trim();
      const res = await api2.post('/api/auth/nickname', { nickname: displayName });
      return patchLocal(res && res.user, { displayName, name: displayName });
    }
    case 'savePhone': {
      const phone = String(extra.phone || '').replace(/\s/g, '');
      const res = await api2.post('/api/auth/phone', { phone });
      return patchLocal(res && res.user, { phone });
    }
    case 'saveDorm': {
      const body = {
        dorm: extra.dorm || '',
        dorm_room: extra.room || '',
        pickup: extra.pickup || ''
      };
      if (['male', 'female'].includes(extra.gender)) body.dorm_type = extra.gender;
      const res = await api2.post('/api/auth/dorm', body);
      return patchLocal(res && res.user, {
        dorm: extra.dorm || '',
        room: extra.room || '',
        pickup: extra.pickup || ''
      });
    }
    case 'saveAvatar': {
      const url = extra.avatarUrl !== undefined ? extra.avatarUrl : (extra.url || extra.fileID || '');
      // /api/auth/avatar 是 multipart 上传，只收 file；本地已有 URL（/uploads/avatars/…）
      // 时用 /avatar-url 落库，否则别人看到的一直是微信头像。
      if (url) {
        if (/^\/uploads\/avatars\//.test(url)) await api2.post('/api/auth/avatar-url', { url });
        else if (/^https?:/.test(url)) await api2.post('/api/auth/avatar-url', { url }).catch(() => {});
      }
      return patchLocal(null, { avatarUrl: url });
    }
    case 'selectCampus': case 'campusInterest': case 'requestSchool': {
      const nextCampus = tc.normalizeCampusId(extra.campusId || extra.campus || (store.get().profile && store.get().profile.campusId), 'sip');
      const prevCampus = tc.currentCampus();
      let serverUser = null;
      if (action === 'selectCampus' && require('./util').getToken()) {
        const res = await api2.post('/api/auth/campus', { campus: nextCampus }).catch(() => null);
        if (res && res.user) {
          serverUser = res.user;
          require('./util').setAuth(require('./util').getToken(), res.user);
        }
      }
      store.update(s => {
        s.profile = {
          ...s.profile,
          universityId: extra.universityId || s.profile.universityId || 'xjtlu',
          campusId: action === 'selectCampus' ? nextCampus : (s.profile.campusId || 'sip'),
          onboarded: true
        };
        if (action === 'selectCampus' && nextCampus !== prevCampus) {
          // 切换校区立即清空上一个校区的公开大厅/行程缓存，确保园区与太仓完全隔离
          s.publicJobs = [];
          s.openTrips = [];
          s.publicTrips = [];
        }
        if (action === 'campusInterest') s.campusInterest = extra;
      });
      return { account: shape(serverUser || require('./util').getUser() || {}) };
    }
    case 'agreeRules': {
      // 认证中的用户 runner_status 还是 pending，shape() 不会给 runnerRulesAccepted，
      // 页面判断 accepted 时用 runnerRulesPending，这里两个一起置位，避免「点继续没反应」
      store.update(s => { s.runnerRulesAccepted = true; s.runnerRulesPending = true; });
      return { account: shape(require('./util').getUser() || {}) };
    }
    case 'apply': {
      const a = extra.application || {};
      const res = await api2.post('/api/runner/apply', {
        real_name: a.realName || '',
        student_no: a.studentId || '',
        gender: a.gender || '',
        phone: a.phone || ''
      });
      if (res && res.ok === false) throw Error(res.message || '提交失败');
      return { account: shape((res && res.user) || require('./util').getUser() || {}) };
    }
    case 'adminLogin': {
      const r = await api2.adminLogin(extra.username, extra.password);
      // 管理员登录返回的是管理员身份 token，换掉本地 token 后 /api/admin/* 才通得过
      if (r && r.token) { require('./util').setToken(r.token); wx.setStorageSync('admin_ok', '1'); }
      return r;
    }
    case 'adminLogout':
      wx.removeStorageSync('admin_ok');
      require('./util').clearToken();   // 管理员 token 不留在设备上
      return { ok: true };
    case 'adminStatus': {
      // 还没用管理员账号登录过就别打 /api/admin/stats，不然控制台一串 401
      if (wx.getStorageSync('admin_ok') !== '1') return { ok: true, admin: false };
      try {
        const res = await api2.get('/api/admin/stats');
        return { ok: true, admin: !!(res && res.ok !== false) };
      } catch (_) {
        wx.removeStorageSync('admin_ok');
        return { ok: true, admin: false };
      }
    }
    case 'adminDashboard': {
      if (wx.getStorageSync('admin_ok') !== '1') throw { code: 'UNAUTHORIZED', message: '请先用管理员账号登录' };
      const res = await api2.get('/api/admin/stats');
      const raw = (res && res.stats) || res || {};
      // 待审核申请不在 stats 里，单独取；之前读 res.applications 永远是空数组
      const runners = await api2.get('/api/admin/runners').catch(() => ({ list: [] }));
      const applications = (runners.list || []).filter((r) => r.runner_status === 'pending').map((r) => ({
        // 模板用 item.accountId / item.studentId 作为按钮 data-id 与展示字段
        id: r.id, accountId: r.id, nickname: r.nickname || ('U' + r.id), realName: r.real_name || '',
        gender: r.gender || '',
        studentNo: r.student_no || '', studentId: r.student_no || '', phone: r.phone || '',
        submittedAt: Number(r.applied_at ? Date.parse(String(r.applied_at).replace(' ', 'T') + 'Z') : 0) || 0
      }));
      return {
        ok: true,
        stats: {
          total: Number(raw.total || 0),
          waiting: Number(raw.waiting || raw.pending || 0),
          unpaid: Number(raw.unpaid || 0),
          completed: Number(raw.completed || raw.confirmed || 0),
          // 服务端字段是 total_users / total_users_display，之前读 raw.users 恒为 0
          users: Number(raw.total_users_display || raw.total_users || raw.users || 0),
          runners: Number(raw.runners || 0)
        },
        applications
      };
    }
    case 'adminCsList': {
      const res = await api2.get('/api/admin/cs/conversations?limit=100');
      return { ok: true, list: Array.isArray(res && res.list) ? res.list : [] };
    }
    case 'adminCsMessages': {
      const res = await api2.get('/api/admin/cs/messages?user_id=' + Number(extra.userId || 0));
      // 服务端返回字段是 list（客服消息 + 订单反馈合并的时间线）
      const list = (res && (res.list || res.messages)) || [];
      const fullMedia = (raw) => {
        const s = String(raw || '').trim();
        if (!s) return '';
        if (/^(https?:|wxfile:|data:|cloud:|\/assets\/)/i.test(s)) return s;
        return require('./config').baseUrl + (s.startsWith('/') ? s : '/' + s);
      };
      return { ok: true, messages: list.map((m) => {
        const img = fullMedia(m.image || m.photo || '');
        return {
          id: m.id,
          text: m.content || m.text || '', image: img, photo: img,
          mine: (m.direction || '') !== 'user', fromUser: (m.direction || '') === 'user', recalled: !!m.recalled_at,
          at: m.created_at || m.at || '', kind: m.kind || ''
        };
      }) };
    }
    case 'adminCsUploadImage': {
      const path = String(extra.path || '');
      const token = require('./util').getToken();   // 管理员登录后 token 已在本地
      const res = await new Promise((resolve, reject) => {
        wx.uploadFile({
          url: require('./config').baseUrl + '/api/cs/upload',
          filePath: path, name: 'file',
          header: token ? { Authorization: 'Bearer ' + token } : {},
          success: (r) => { try { resolve(JSON.parse(r.data)); } catch (e) { reject(Error('上传失败')); } },
          fail: (e) => reject(Error((e && e.errMsg) || '上传失败'))
        });
      });
      if (!res || res.ok === false) throw Error((res && res.message) || '上传失败');
      return { ok: true, image: res.image || res.url || '' };
    }
    case 'adminCsReply': {
      const res = await api2.post('/api/admin/cs/reply', { user_id: Number(extra.userId || 0), content: String(extra.content || ''), ...(extra.image ? { image: String(extra.image) } : {}) });
      return { ok: !!(res && res.ok) };
    }
    case 'adminOrders': {
      const res = await api2.get('/api/admin/orders', extra);
      const rawList = (res && (res.orders || res.list)) || [];
      const toRequest = require('./xp-orders').toRequest;
      return { ok: true, orders: rawList.map(o => toRequest(o)) };
    }
    case 'review': {
      // 2026-11-26: the server has no /review route. The web admin (pararouter.cn/admin) uses
      // POST /api/admin/runners/:uid/approve and POST /api/admin/runners/:uid/reject { reason }, so use the same.
      const uid = encodeURIComponent(String(extra.accountId || ''));
      if (!uid) throw Error('找不到这份跑手申请');
      if (extra.decision === 'approve') return api2.post('/api/admin/runners/' + uid + '/approve', {});
      if (extra.decision === 'reject') return api2.post('/api/admin/runners/' + uid + '/reject', { reason: String(extra.note || '').trim() || '资料未通过审核' });
      throw Error('未知的审核操作：' + extra.decision);
    }
    default:
      throw Error('该账号操作尚未接入西浦跑后端：' + action);
  }
}
function patchLocal(user, patch) {
  store.update(s => { s.profile = { ...s.profile, ...patch }; });
  const account = shape(user || require('./util').getUser() || {});
  account.profile = { ...account.profile, ...patch };
  return { account };
}

module.exports = { login, status, shape, call };
