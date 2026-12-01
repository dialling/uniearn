const api = require('../lib/api');
const util = require('../lib/util');

const ROLE_LABEL = { student: '学生', runner: '跑腿员', admin: '管理员' };
const ROLE_OPTIONS = [
  { key: 'student', label: '学生' },
  { key: 'runner', label: '跑腿员' },
];
const FILTER_OPTIONS = [
  { key: '', label: '全部角色' },
  { key: 'student', label: '学生' },
  { key: 'runner', label: '跑腿员' },
  { key: 'admin', label: '管理员' },
];

Page({
  data: {
    users: [],
    q: '',
    roleIndex: 0,
    filterOptions: FILTER_OPTIONS,
    loading: true,
  },

  onLoad(options) {
    const roleIndex = FILTER_OPTIONS.findIndex((f) => f.key && f.key === (options && options.role));
    if (roleIndex > 0) this.setData({ roleIndex });
  },

  onShow() { this.loadUsers(); },
  onPullDownRefresh() { this.loadUsers(() => wx.stopPullDownRefresh()); },

  onQ(e) { this.setData({ q: e.detail.value }); },
  onRoleFilter(e) { this.setData({ roleIndex: Number(e.detail.value) }); this.loadUsers(); },
  doSearch() { this.loadUsers(); },

  loadUsers(done) {
    this.setData({ loading: true });
    const p = {};
    const role = FILTER_OPTIONS[this.data.roleIndex].key; if (role) p.role = role;
    if (this.data.q.trim()) p.q = this.data.q.trim();
    api.get('/api/admin/users', p).then((res) => {
      const users = (res.list || []).map((u) => {
        const photoUrl = util.fullUrl(u.student_id_photo || u.photo || '');
        const photoThumbUrl = util.fullUrl(u.student_id_photo_thumb || u.student_id_photo || u.photo || '');
        return {
          ...u,
          initial: (u.nickname || '?').slice(0, 1),
          roleLabel: ROLE_LABEL[u.role] || u.role,
          roleOptions: ROLE_OPTIONS,
          phoneShow: u.phone || '未填写',
          runnerStatus: u.runner_status || 'none',
          runnerLabel: u.runner_status === 'approved' ? '已认证' : u.runner_status === 'pending' ? '待审核' : u.runner_status === 'rejected' ? '未通过' : (u.runner_revoke_reason ? '已撤回' : '未申请'),
          genderLabel: u.gender === 'male' ? '男生' : (u.gender === 'female' ? '女生' : ''),
          dormType: (u.dorm_type === 'male' || u.dorm_type === 'female') ? u.dorm_type : '',
          dormLabel: u.dorm_type === 'male' ? '男寝' : (u.dorm_type === 'female' ? '女寝' : ''),
          revokeReason: u.runner_revoke_reason || '',
          hasPhoto: !!photoUrl,
          photoUrl,
          photoThumbUrl,
          banned: !!u.banned,
          bannedLabel: !!u.banned ? '已封禁' : '正常',
        };
      });
      this.setData({ users, loading: false });
      if (done) done();
    }).catch((err) => {
      this.setData({ loading: false });
      if (done) done();
      if (err && err.code === 'UNAUTHORIZED') { wx.reLaunch({ url: '/pages/admin/index' }); return; }
      if (err && err.code === 'FORBIDDEN') { wx.showToast({ title: '需要管理员权限', icon: 'none' }); }
      else wx.showToast({ title: (err && err.message) || '加载失败', icon: 'none' });
    });
  },

  previewPhoto(e) {
    const url = e.currentTarget.dataset.url;
    if (!url) return;
    wx.previewImage({ current: url, urls: [url] });
  },

  revokeRunner(e) {
    const id = e.currentTarget.dataset.id;
    wx.showModal({
      title: '撤回跑腿员身份',
      content: '撤回后 TA 将无法接单，需要重新提交认证。已在进行的订单不受影响。',
      editable: true,
      placeholderText: '撤回原因（选填，会展示给对方）',
      confirmText: '确认撤回',
      cancelText: '再想想',
      success: (r) => {
        if (!r.confirm) return;
        api.post('/api/admin/runners/' + id + '/revoke', { reason: (r.content || '').trim() })
          .then(() => { wx.showToast({ title: '已撤回跑腿员身份', icon: 'success' }); this.loadUsers(); })
          .catch((err) => wx.showToast({ title: (err && err.message) || '撤回失败', icon: 'none' }));
      },
    });
  },

  approveRunner(e) {
    const id = e.currentTarget.dataset.id;
    wx.showModal({
      title: '通过跑腿员认证',
      content: '确认该用户通过跑腿员认证（可接单）？',
      success: (r) => {
        if (!r.confirm) return;
        api.post('/api/admin/runners/' + id + '/approve').then(() => {
          wx.showToast({ title: '已通过认证', icon: 'success' });
          this.loadUsers();
        }).catch((err) => {
          wx.showToast({ title: (err && err.message) || '操作失败', icon: 'none' });
          this.loadUsers();
        });
      },
    });
  },

  rejectRunner(e) {
    const id = e.currentTarget.dataset.id;
    wx.showModal({
      title: '驳回跑腿员认证',
      editable: true,
      placeholderText: '请输入驳回原因（展示给用户）',
      success: (r) => {
        if (!r.confirm) return;
        api.post('/api/admin/runners/' + id + '/reject', { reason: (r.content || '').trim() || '学生证信息不符' }).then(() => {
          wx.showToast({ title: '已驳回', icon: 'none' });
          this.loadUsers();
        }).catch((err) => {
          wx.showToast({ title: (err && err.message) || '操作失败', icon: 'none' });
          this.loadUsers();
        });
      },
    });
  },

  onChangeRole(e) {
    const id = e.currentTarget.dataset.id;
    const cur = e.currentTarget.dataset.role;
    const idx = Number(e.detail.value);
    const role = ROLE_OPTIONS[idx].key;
    if (role === cur) return;
    wx.showModal({
      title: '调整角色',
      content: '将该用户的角色调整为「' + ROLE_LABEL[role] + '」？',
      success: (r) => {
        if (!r.confirm) return;
        api.post('/api/admin/users/' + id + '/role', { role }).then(() => {
          wx.showToast({ title: '角色已更新', icon: 'success' });
          this.loadUsers();
        }).catch((err) => {
          wx.showToast({ title: (err && err.message) || '更新失败', icon: 'none' });
          this.loadUsers();
        });
      },
    });
  },

  banUser(e) {
    const id = e.currentTarget.dataset.id;
    wx.showModal({
      title: '封禁账号',
      content: '封禁后该用户将无法登录和使用。确定封禁？',
      success: (r) => {
        if (!r.confirm) return;
        api.post('/api/admin/users/' + id + '/ban').then(() => {
          wx.showToast({ title: '已封禁', icon: 'none' });
          this.loadUsers();
        }).catch((err) => {
          wx.showToast({ title: (err && err.message) || '操作失败', icon: 'none' });
          this.loadUsers();
        });
      },
    });
  },

  unbanUser(e) {
    const id = e.currentTarget.dataset.id;
    api.post('/api/admin/users/' + id + '/unban').then(() => {
      wx.showToast({ title: '已解封', icon: 'success' });
      this.loadUsers();
    }).catch((err) => {
      wx.showToast({ title: (err && err.message) || '操作失败', icon: 'none' });
      this.loadUsers();
    });
  },
});
