const api = require('../lib/api');
const util = require('../lib/util');

const STATUS_OPTIONS = [
  { key: '', label: '全部状态' },
  { key: 'pending', label: '待接单' },
  { key: 'unpaid', label: '未付款' },
  { key: 'accepted', label: '已接单' },
  { key: 'picked_up', label: '配送中' },
  { key: 'completed', label: '已完成' },
  { key: 'cancelled', label: '已取消' },
];
const CAMPUS_OPTIONS = [
  { key: '', label: '全部校区' },
  { key: 'sip', label: '园区校区' },
  { key: 'taicang', label: '太仓校区' },
];
const TYPE_OPTIONS = [
  { key: '', label: '全部类型' },
  { key: 'food', label: '外卖' },
  { key: 'express', label: '快递' },
  { key: 'night', label: '夜市' },
  { key: 'buy', label: '代买' },
  { key: 'other', label: '其他' },
];

Page({
  data: {
    orders: [],
    campusIndex: 0,
    statusIndex: 0,
    typeIndex: 0,
    q: '',
    campusOptions: CAMPUS_OPTIONS,
    statusOptions: STATUS_OPTIONS,
    typeOptions: TYPE_OPTIONS,
    loading: true,
  },

  onLoad(options) {
    const statusIndex = STATUS_OPTIONS.findIndex((s) => s.key && s.key === (options && options.status));
    if (statusIndex > 0) this.setData({ statusIndex });
    const campusIndex = CAMPUS_OPTIONS.findIndex((c) => c.key && c.key === (options && options.campus));
    if (campusIndex > 0) this.setData({ campusIndex });
  },

  onShow() { this.loadOrders(); },
  onPullDownRefresh() { this.loadOrders(() => wx.stopPullDownRefresh()); },

  onCampus(e) { this.setData({ campusIndex: Number(e.detail.value) }); this.loadOrders(); },
  onStatus(e) { this.setData({ statusIndex: Number(e.detail.value) }); this.loadOrders(); },
  onType(e) { this.setData({ typeIndex: Number(e.detail.value) }); this.loadOrders(); },
  onQ(e) { this.setData({ q: e.detail.value }); },
  doSearch() { this.loadOrders(); },

  loadOrders(done) {
    this.setData({ loading: true });
    const p = {};
    const campus = CAMPUS_OPTIONS[this.data.campusIndex].key; if (campus) p.campus = campus;
    const status = STATUS_OPTIONS[this.data.statusIndex].key; if (status) p.status = status;
    const type = TYPE_OPTIONS[this.data.typeIndex].key; if (type) p.type = type;
    if (this.data.q.trim()) p.q = this.data.q.trim();
    api.get('/api/admin/orders', p).then((res) => {
      this.setData({ orders: (res.list || res.orders || []).map((o) => this.decorate(o)), loading: false });
      if (done) done();
    }).catch((err) => {
      this.setData({ loading: false });
      if (done) done();
      if (err && err.code === 'UNAUTHORIZED') { wx.reLaunch({ url: '/pages/admin/index' }); return; }
      if (err && err.code === 'FORBIDDEN') { wx.showToast({ title: '需要管理员权限', icon: 'none' }); }
      else wx.showToast({ title: (err && err.message) || '加载失败', icon: 'none' });
    });
  },

  decorate(o) {
    o.campusKey = String(o.campus || '').toLowerCase() === 'taicang' ? 'taicang' : 'sip';
    o.campusText = o.campusKey === 'taicang' ? '太仓' : '园区';
    o.rewardText = util.money(o.reward);
    o.unpaid = o.status === 'pending' && o.payment_status === 'unpaid';
    o.statusText = o.unpaid ? '未付款' : (o.status === 'pending' ? '待接单' : util.statusLabel(o.status));
    o.statusClass = o.unpaid ? 'unpaid' : o.status;
    o.unpaidLeftText = o.unpaid ? util.unpaidLeftText(o) : '';
    o.typeText = util.typeLabel(o.type);
    o.typeIcon = util.typeIcon(o.type);
    o.pubInitial = o.publisher && o.publisher.nickname ? o.publisher.nickname.slice(0, 1) : '?';
    o.accInitial = o.acceptor && o.acceptor.nickname ? o.acceptor.nickname.slice(0, 1) : '?';
    o.accPhoneText = (o.acceptor && o.acceptor.phone) ? (' · ' + o.acceptor.phone) : '';
    o.timeShort = o.created_at ? String(o.created_at).slice(5, 16) : '';
    const imgs = [];
    if (Array.isArray(o.images)) o.images.forEach((x) => { const u = util.fullUrl(x); if (u) imgs.push(u); });
    const proof = util.fullUrl(o.delivery_photo || '');
    if (proof) imgs.push(proof);
    o.allPhotos = [...new Set(imgs)];
    return o;
  },

  goDetail(e) {
    const id = Number(e.currentTarget.dataset.id);
    const o = (this.data.orders || []).find((x) => Number(x.id) === id);
    if (!o) return;
    const actions = ['查看订单详情', '复制订单号'];
    if (o.allPhotos && o.allPhotos.length) actions.push('查看订单/送达图片（' + o.allPhotos.length + '张）');
    if (o.publisher && o.publisher.id) actions.push('客服联系发布人');
    if (['pending', 'accepted', 'picked_up'].includes(o.status)) actions.push('取消订单');
    if (o.payment_status === 'paid' && ['accepted', 'picked_up', 'completed'].includes(o.status)) actions.push('管理员核实退款');
    wx.showActionSheet({
      itemList: actions,
      success: (res) => {
        const picked = actions[res.tapIndex];
        if (picked === '查看订单详情') {
          const lines = [
            '单号：' + (o.order_no || ('#' + o.id)),
            '校区：' + (o.campusKey === 'taicang' ? '太仓校区' : '园区校区'),
            '状态：' + o.statusText + '（支付：' + (o.payment_status || '—') + '）',
            '金额：¥' + o.rewardText,
            '取件：' + (o.pickup_location || '—'),
            '送达：' + (o.delivery_location || '—'),
            '发布人：' + ((o.publisher && o.publisher.nickname) || '—') + (o.recipient_phone ? (' · ' + o.recipient_phone) : ''),
            '跑腿员：' + ((o.acceptor && o.acceptor.nickname) || '无') + (o.accPhoneText || ''),
            o.cancel_reason ? ('取消原因：' + o.cancel_reason) : '',
          ].filter(Boolean).join('\n');
          wx.showModal({ title: o.title || '订单详情', content: lines, showCancel: false });
        } else if (picked === '复制订单号') {
          wx.setClipboardData({ data: String(o.order_no || o.id) });
        } else if (picked && picked.startsWith('查看订单/送达图片')) {
          wx.previewImage({ current: o.allPhotos[0], urls: o.allPhotos });
        } else if (picked === '客服联系发布人') {
          require('../../../utils/nav').navigateTo({ url: '/pages/admin/cs-chat/cs-chat?user_id=' + o.publisher.id + '&nick=' + encodeURIComponent(o.publisher.nickname || '') });
        } else if (picked === '取消订单') {
          wx.showModal({
            title: '确认取消订单',
            editable: true,
            placeholderText: '取消原因（选填）',
            success: (m) => {
              if (!m.confirm) return;
              api.post('/api/orders/' + o.id + '/cancel', { cancel_reason: (m.content || '').trim() || '其他' }).then(() => {
                wx.showToast({ title: '已取消', icon: 'success' });
                this.loadOrders();
              }).catch((err) => wx.showToast({ title: (err && err.message) || '取消失败', icon: 'none' }));
            },
          });
        } else if (picked === '管理员核实退款') {
          wx.showModal({
            title: '确认退款',
            editable: true,
            placeholderText: '退款原因（选填）',
            success: (m) => {
              if (!m.confirm) return;
              api.post('/api/admin/orders/' + o.id + '/refund', { reason: (m.content || '').trim() || '管理员核实后退款' }).then(() => {
                wx.showToast({ title: '已发起退款', icon: 'success' });
                this.loadOrders();
              }).catch((err) => wx.showToast({ title: (err && err.message) || '退款失败', icon: 'none' }));
            },
          });
        }
      },
    });
  },
});
