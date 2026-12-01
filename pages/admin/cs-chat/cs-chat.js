const api = require('../lib/api');
const util = require('../lib/util');

// Original XP admin conversation page: handles both general customer service (user_id)
// and order complaints (report_id), with full image display, click-to-zoom preview, and image/text replies.
Page({
  data: {
    isAdmin: false,
    userId: 0,
    reportId: 0,
    reportOpen: false,
    nickname: '',
    messages: [],
    input: '',
    sending: false,
    loading: true,
    loadError: false,
    lastId: '',          // scroll-into-view：列表滚到最新一条
  },

  onLoad(options) {
    const userId = Number((options && options.user_id) || 0);
    const reportId = Number((options && options.report_id) || 0);
    let nickname = '';
    try { nickname = decodeURIComponent((options && options.nick) || ''); } catch (_) { nickname = ''; }
    const isAdmin = util.isAdmin();
    this.setData({ userId, reportId, nickname, isAdmin, loading: isAdmin && !!(userId || reportId) });
    if (!isAdmin || (!userId && !reportId)) return;
    wx.setNavigationBarTitle({ title: reportId ? ('订单投诉 #' + reportId) : (nickname ? ('客服 · ' + nickname) : '客服会话') });
    this.loadMessages();
  },

  onShow() { if (this._loaded) this.loadMessages(); },
  onPullDownRefresh() { this.loadMessages(() => wx.stopPullDownRefresh()); },

  handleAuthError(err) {
    if (err && err.code === 'UNAUTHORIZED') {
      wx.showToast({ title: err.message || '登录已失效，请重新登录', icon: 'none' });
      setTimeout(() => wx.reLaunch({ url: '/pages/admin/index' }), 400);
      return true;
    }
    return false;
  },

  loadMessages(done) {
    const { userId, reportId } = this.data;
    if (!userId && !reportId) { if (done) done(); return; }
    const request = reportId
      ? api.get('/api/admin/reports/' + reportId + '/messages')
      : api.get('/api/admin/cs/messages', { user_id: userId });
    request.then((res) => {
      this._loaded = true;
      const rows = Array.isArray(res && res.list) ? res.list.slice() : [];
      if (reportId && res.report && !rows.some((m) => m.direction === 'user')) {
        const report = res.report;
        rows.unshift({ id: 'initial', direction: 'user', content: report.detail || report.reason });
        let evidence = [];
        try { evidence = Array.isArray(report.images) ? report.images : JSON.parse(report.images || '[]'); } catch (_) {}
        evidence.forEach((image, i) => {
          if (image) rows.push({ id: 'evidence-' + i, direction: 'user', image });
        });
      }
      const list = rows.map((m, idx) => {
        const imageUrl = util.fullUrl(m.image || m.photo || '');
        const text = String(m.content || m.text || '');
        return {
          ...m,
          id: m.id != null ? String(m.id) : ('m-' + idx),
          content: text,
          mine: (m.direction || '') !== 'user', // 客服/团队/管理员发的靠右，用户发的靠左
          tag: m.kind === 'broadcast' ? '群发' : m.kind === 'auto' ? '自动消息' : m.order_id ? ('订单 #' + m.order_id) : '',
          timeShort: m.created_at ? String(m.created_at).slice(5, 16) : '',
          imageUrl,
        };
      });
      this.setData({
        messages: list,
        reportOpen: !!(res && res.report && res.report.status === 'open'),
        loading: false,
        loadError: false,
        nickname: (res && res.user && res.user.nickname) || this.data.nickname,
        lastId: list.length ? ('c' + list[list.length - 1].id) : '',
      });
    }).catch((err) => {
      this.setData({ loading: false, loadError: true });
      this.handleAuthError(err);
    }).then(() => { if (done) done(); });
  },

  onInput(e) { this.setData({ input: e.detail.value }); },

  previewImage(e) {
    const url = e.currentTarget.dataset.url;
    if (!url) return;
    const urls = (this.data.messages || []).map((m) => m.imageUrl).filter(Boolean);
    wx.previewImage({ current: url, urls: urls.length ? urls : [url] });
  },

  reply(body) {
    const { reportId, userId } = this.data;
    return reportId
      ? api.post('/api/admin/reports/' + reportId + '/reply', body)
      : api.post('/api/admin/cs/reply', { user_id: userId, ...body });
  },

  resolve() {
    const { reportId, reportOpen, sending } = this.data;
    if (!reportId || !reportOpen || sending) return;
    wx.showModal({
      title: '标记投诉已处理',
      editable: true,
      placeholderText: '处理结果会告知投诉人',
      success: async (result) => {
        if (!result.confirm || this.data.sending) return;
        this.setData({ sending: true });
        try {
          await api.post('/api/admin/reports/' + reportId + '/handle', { action: 'none', note: (result.content || '').trim() || '已核实处理' });
          this.loadMessages();
        } catch (error) {
          if (!this.handleAuthError(error)) wx.showToast({ title: (error && error.message) || '操作失败', icon: 'none' });
        } finally {
          this.setData({ sending: false });
        }
      },
    });
  },

  send() {
    if (this.data.sending) return;
    const content = String(this.data.input || '').trim();
    if (!content) return;
    this.setData({ sending: true });
    this.reply({ content }).then(() => {
      this.setData({ input: '', sending: false });
      this.loadMessages();
    }).catch((err) => {
      this.setData({ sending: false });
      if (!this.handleAuthError(err)) wx.showToast({ title: (err && err.message) || '发送失败', icon: 'none' });
    });
  },

  // 回图：先压缩上传到 /api/cs/upload 再作为一条图片留言发出
  pickImage() {
    if (this.data.sending) return;
    util.pickImage({ count: 1 }, (files) => {
      const file = files && files[0];
      if (!file || !file.tempFilePath) return;
      this.setData({ sending: true });
      wx.showLoading({ title: '上传中…' });
      api.upload('/api/cs/upload', 'file', file.tempFilePath).then((r) => {
        wx.hideLoading();
        const rawUrl = r && (r.url || r.image);
        if (!rawUrl) throw new Error('图片上传失败');
        return this.reply({ image: rawUrl });
      }).then(() => {
        this.setData({ sending: false });
        this.loadMessages();
      }).catch((err) => {
        wx.hideLoading();
        this.setData({ sending: false });
        if (!this.handleAuthError(err)) wx.showToast({ title: (err && err.message) || '图片发送失败', icon: 'none' });
      });
    });
  },
});
