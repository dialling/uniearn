const api = require('./lib/api');
const util = require('./lib/util');

const STAT_CARDS = [
  { k: '总订单', key: 'total', url: '/pages/admin/orders/orders' },
  { k: '待接单', key: 'pending', url: '/pages/admin/orders/orders?status=pending' },
  { k: '未付款', key: 'unpaid', url: '/pages/admin/orders/orders?status=unpaid', warn: true },
  { k: '已完成', key: 'completed', url: '/pages/admin/orders/orders?status=completed' },
  { k: '平台用户', key: 'total_users', url: '/pages/admin/users/users' },
  { k: '跑腿员', key: 'runners', url: '/pages/admin/users/users?role=runner' },
];

Page({
  data: {
    user: null,
    isAdmin: false,
    loginUsername: '',
    loginPassword: '',
    loginBusy: false,
    loginError: '',
    cards: [],
    runners: [],
    loadingRunners: true,
    addresses: [],
    loadingAddresses: true,
    statusBarHeight: 20,
    // 订单投诉
    reports: [],
    reportLoadError: false,
    loadingReports: true,
    // 客服留言（用户的留言列表 + 未读数）
    csList: [],
    csUnread: 0,
    loadingCs: true,
    // 客服群发
    userTotal: 0,
    bcContent: '',
    bcImage: '',        // 已上传的 /uploads/cs/... 相对地址（'' = 只发文字）
    bcImageUrl: '',     // 同上的完整地址，仅用于预览
    bcSending: false,
    bcResult: '',
  },

  onLoad() {
    let info = {};
    try { info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync(); } catch (_) {}
    this.setData({ statusBarHeight: info.statusBarHeight || 20 });
  },

  onShow() {
    const user = util.getUser();
    const isAdmin = util.isAdmin();
    this.setData({ user, isAdmin, loginError: '' });
    if (isAdmin) this.loadAll();
  },

  loadAll() {
    this.loadStats();
    this.loadRunners();
    this.loadAddresses();
    this.loadCsConversations();
    this.loadReports();
  },

  handleAuthError(err) {
    if (err && err.code === 'UNAUTHORIZED') {
      util.clearAuth();
      this.setData({ isAdmin: false, user: null, loginError: err.message || '登录已失效，请重新登录管理员账号' });
      return true;
    }
    return false;
  },

  // 管理员登录（独立保存于 xp_admin_v1，不影响学生微信登录态）
  onLoginField(e) {
    const field = e.currentTarget.dataset.field;
    if (field === 'loginUsername' || field === 'loginPassword') {
      this.setData({ [field]: e.detail.value });
    }
  },

  async doLogin() {
    if (this.data.loginBusy) return;
    const username = String(this.data.loginUsername || '').trim();
    const password = String(this.data.loginPassword || '');
    if (!username || !password) {
      this.setData({ loginError: '请输入管理员账号和密码' });
      return;
    }
    this.setData({ loginBusy: true, loginError: '' });
    try {
      const res = await api.login(username, password);
      if (!res || !res.token || !res.user || res.user.role !== 'admin') {
        throw { message: '需要管理员权限' };
      }
      util.setAuth(res.token, res.user);
      this.setData({ loginBusy: false, loginPassword: '', user: res.user, isAdmin: true });
      this.loadAll();
    } catch (err) {
      this.setData({ loginBusy: false, loginPassword: '', loginError: (err && err.message) || '登录失败' });
    }
  },

  // 返回首页
  goHome() { wx.reLaunch({ url: '/pages/jobs/index' }); },

  // 退出管理员登录（只清管理员会话，不破坏普通学生登录态）
  logout() {
    wx.showModal({
      title: '退出管理后台',
      content: '将退出当前管理员账号，确定吗？',
      confirmText: '退出',
      cancelText: '取消',
      success: (r) => {
        if (!r.confirm) return;
        util.clearAuth();
        this.setData({ isAdmin: false, user: null, loginPassword: '', loginError: '' });
      },
    });
  },

  onPullDownRefresh() {
    if (this.data.isAdmin) this.loadAll();
    wx.stopPullDownRefresh();
  },

  loadStats() {
    api.get('/api/admin/stats').then((res) => {
      const st = res.stats || {};
      const totalUsers = st.total_users_display != null ? st.total_users_display : (st.total_users || 0);
      this.setData({
        userTotal: st.total_users || totalUsers || 0,
        cards: STAT_CARDS.map((c) => {
          const rawVal = c.key === 'total_users' ? totalUsers : st[c.key];
          const value = rawVal != null ? rawVal : '—';
          return { ...c, value, alert: !!(c.warn && Number(value) > 0) };
        }),
      });
    }).catch((err) => { this.handleAuthError(err); });
  },

  // 只拉「待审核」的跑腿员认证申请
  loadRunners() {
    this.setData({ loadingRunners: true });
    api.get('/api/admin/runners').then((res) => {
      const pending = (res.list || []).filter((u) => u.runner_status === 'pending');
      this.setData({
        runners: pending.map((u) => ({
          id: u.id,
          nickname: u.nickname || ('用户#' + u.id),
          campus: u.campus || '',
          phone: u.phone || '',
          statusText: '待审核',
          photo: util.fullUrl(u.photo || u.student_id_photo || ''),
          realName: u.real_name || '',
          student_no: u.student_no || '',
          verifyLabel: u.verify_mode === 'photo' ? '学生证照片（旧）'
            : (u.verify_mode === 'info' ? '学号 + 手机号' : '未提交'),
          reason: u.reject_reason || '',
        })),
        loadingRunners: false,
      });
    }).catch((err) => {
      this.setData({ loadingRunners: false });
      this.handleAuthError(err);
    });
  },

  previewRunnerPhoto(e) {
    const url = e.currentTarget.dataset.url;
    if (url) wx.previewImage({ current: url, urls: [url] });
  },

  // 聚合所有用户的常用地址（姓名/电话/宿舍区/房间号/外卖柜位置）
  loadAddresses() {
    this.setData({ loadingAddresses: true });
    api.get('/api/admin/addresses').then((res) => {
      const list = (res.list || []).map((a) => ({
        id: a.id,
        owner: a.owner_nick || '?',
        name: a.name || '',
        realName: a.real_name || '',
        phone: a.phone || '',
        area: a.area || '',
        room: a.address || '',
        locker: a.locker || '',
        created: (a.created_at || '').slice(5, 16),
      }));
      this.setData({ addresses: list, loadingAddresses: false });
    }).catch((err) => {
      this.setData({ loadingAddresses: false });
      this.handleAuthError(err);
    });
  },

  approve(e) {
    const id = e.currentTarget.dataset.id;
    wx.showModal({
      title: '通过认证',
      content: '确定通过该跑腿员认证，并将其设为跑腿员吗？',
      success: (r) => {
        if (!r.confirm) return;
        api.post('/api/admin/runners/' + id + '/approve').then(() => {
          wx.showToast({ title: '已通过', icon: 'success' });
          this.loadRunners();
          this.loadStats();
        }).catch((err) => {
          if (!this.handleAuthError(err)) wx.showToast({ title: (err && err.message) || '操作失败', icon: 'none' });
        });
      },
    });
  },

  reject(e) {
    const id = e.currentTarget.dataset.id;
    wx.showModal({
      title: '驳回认证',
      editable: true,
      placeholderText: '请输入驳回原因',
      success: (r) => {
        if (!r.confirm) return;
        const reason = (r.content || '').trim() || '学生证信息不符，无法通过审核';
        api.post('/api/admin/runners/' + id + '/reject', { reason }).then(() => {
          wx.showToast({ title: '已驳回', icon: 'success' });
          this.loadRunners();
        }).catch((err) => {
          if (!this.handleAuthError(err)) wx.showToast({ title: (err && err.message) || '操作失败', icon: 'none' });
        });
      },
    });
  },

  async loadReports() {
    this.setData({ loadingReports: true, reportLoadError: false });
    try {
      const result = await api.get('/api/admin/reports?status=open');
      this.setData({ reports: result.list || [] });
    } catch (err) {
      if (!this.handleAuthError(err)) this.setData({ reportLoadError: true });
    } finally {
      this.setData({ loadingReports: false });
    }
  },

  openReport(e) {
    const { id, nick } = e.currentTarget.dataset;
    if (!id) return;
    require('../../utils/nav').navigateTo({ url: '/pages/admin/cs-chat/cs-chat?report_id=' + id + '&nick=' + encodeURIComponent(nick || '') });
  },

  /* ---------- 客服留言 ---------- */
  loadCsConversations() {
    this.setData({ loadingCs: true });
    api.get('/api/admin/cs/conversations', { limit: 100 }).then((res) => {
      this.setData({
        csList: (res.list || []).map((c) => ({
          user_id: c.user_id,
          nickname: c.nickname || ('用户#' + c.user_id),
          unread: Number(c.unread) || 0,
          last_text: c.last_text || (c.last_type === 'image' ? '[图片]' : ''),
          last_at: (c.last_at || '').slice(5, 16),
        })),
        csUnread: Number(res.unread_total) || 0,
        loadingCs: false,
      });
    }).catch((err) => {
      this.setData({ loadingCs: false });
      this.handleAuthError(err);
    });
  },

  openCsChat(e) {
    const id = e.currentTarget.dataset.id;
    if (!id) return;
    require('../../utils/nav').navigateTo({ url: '/pages/admin/cs-chat/cs-chat?user_id=' + id + '&nick=' + encodeURIComponent(e.currentTarget.dataset.nick || '') });
  },

  /* ---------- 客服群发 ---------- */
  bcInput(e) { this.setData({ bcContent: e.detail.value }); },

  bcPickImage() {
    if (this.data.bcSending) return;
    util.pickImage({ count: 1 }, (files) => {
      const file = files && files[0];
      if (!file || !file.tempFilePath) return;
      wx.showLoading({ title: '上传中…' });
      api.upload('/api/cs/upload', 'file', file.tempFilePath).then((r) => {
        wx.hideLoading();
        const rawUrl = r && (r.url || r.image);
        if (!rawUrl) { wx.showToast({ title: '图片上传失败', icon: 'none' }); return; }
        this.setData({ bcImage: rawUrl, bcImageUrl: util.fullUrl(rawUrl) });
      }).catch((err) => {
        wx.hideLoading();
        if (!this.handleAuthError(err)) wx.showToast({ title: (err && err.message) || '图片上传失败', icon: 'none' });
      });
    });
  },

  bcClearImage() { this.setData({ bcImage: '', bcImageUrl: '' }); },
  bcPreviewImage() {
    const url = this.data.bcImageUrl;
    if (url) wx.previewImage({ current: url, urls: [url] });
  },

  bcSend() {
    if (this.data.bcSending) return;
    const content = String(this.data.bcContent || '').trim();
    if (!content && !this.data.bcImage) {
      wx.showToast({ title: '请输入群发内容或附一张图', icon: 'none' });
      return;
    }
    wx.showModal({
      title: '确认群发',
      content: '将发给全部 ' + this.data.userTotal + ' 位用户，写进他们的客服会话，发出去无法撤回。',
      confirmText: '群发',
      cancelText: '取消',
      success: (r) => { if (r.confirm) this.bcDoSend(content); },
    });
  },

  bcDoSend(content) {
    this.setData({ bcSending: true, bcResult: '' });
    api.post('/api/admin/cs/broadcast', { content, image: this.data.bcImage }).then((res) => {
      this.setData({
        bcSending: false, bcContent: '', bcImage: '', bcImageUrl: '',
        bcResult: '已发送给 ' + ((res && res.users) || 0) + ' 位用户',
      });
      wx.showToast({ title: '已群发', icon: 'success' });
    }).catch((err) => {
      this.setData({ bcSending: false, bcResult: (err && err.message) || '群发失败' });
      if (!this.handleAuthError(err)) wx.showToast({ title: (err && err.message) || '群发失败', icon: 'none' });
    });
  },

  openStat(e) {
    const url = e.currentTarget.dataset.url;
    if (url) require('../../utils/nav').navigateTo({ url });
  },

  goOrders() { require('../../utils/nav').navigateTo({ url: '/pages/admin/orders/orders' }); },
  goUsers() { require('../../utils/nav').navigateTo({ url: '/pages/admin/users/users' }); },
});
