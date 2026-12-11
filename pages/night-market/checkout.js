const nm = require('./api');
const draft = require('./draft');
const store = require('../../utils/store');
const orders = require('../../utils/orders');
const rewards = require('../../utils/rewards');
const savedRoutes = require('../../utils/saved-routes');
const ui = require('../../utils/ui');
const tc = require('../../utils/taicang-campus');
const nav = require('../../utils/nav');

// The address check reports in English; turn it into a short line for the checkout page.
function addressProblemText(message, zh) {
  const m = String(message || '');
  if (/phone|mobile/i.test(m)) return zh ? '这个地址缺少正确的手机号，点这里补上' : 'This address needs a valid phone number. Tap to add it.';
  if (/name on the order/i.test(m)) return zh ? '这个地址缺少收件人姓名，点这里补上' : 'This address needs a name. Tap to add it.';
  if (/building|room/i.test(m)) return zh ? '这个地址缺少楼栋或房间号，点这里补上' : 'This address needs a building and room. Tap to add them.';
  if (/deliver/i.test(m)) return zh ? '这个地址缺少具体位置，点这里补上' : 'This address needs an exact place. Tap to add it.';
  return zh ? '这个地址信息不完整，点这里补上' : 'This address is missing some details. Tap to fix it.';
}

Page({
  data: {
    ...require('../../utils/motion').data(),
    zh: true,
    shop: null,
    shopDisplayName: '',
    shopDisplayAddress: '',
    cart: [],
    cartCount: 0,
    foodCents: 0,
    foodYuan: '0.00',
    packingFeeCents: 0,
    packingFeeYuan: '0.00',
    advanceCents: 0,
    advanceYuan: '0.00',

    addrCards: [],
    routeId: '',
    routeName: 'My dorm',
    dorm: '',
    room: '',
    area: '',
    dormGender: '',
    recipientGender: '',
    floor: 0,
    owner: '',
    phone: '',
    phoneDisplay: '',
    dropNote: 'At my door',
    dropMode: 'door',
    destinationType: 'dorm',
    deliveryAddress: '',
    destinationDisplay: '',
    addressReady: false,
    addressProblem: '',
    escrowOpen: false,

    note: '',
    price: 4,
    baseFee: '4.00',
    floorFee: 0,
    runnerFeeYuan: '4.00',
    runnerFeeNet: '4.00',
    coupons: [],
    couponId: '',
    discount: '0.00',
    totalPayable: '4.00',
    posting: false,
  },

  onLoad() {
    const d = draft.get();
    if (!d.shop || !d.cart || !d.cart.length) {
      this.backToMenu();
      return;
    }
    this.couponManual = !!d.couponId;
    const summary = nm.cartSummary(d.cart, d.shop);
    this.setData({
      shop: d.shop,
      cart: d.cart.map(x => ({ ...x, subtotalYuan: nm.yuan(Math.round(Number(x.priceCents) || 0) * Number(x.qty || 0)) })),
      cartCount: summary.itemCount,
      foodCents: summary.foodCents,
      foodYuan: summary.foodYuan,
      packingFeeCents: summary.packingFeeCents,
      packingFeeYuan: summary.packingFeeYuan,
      advanceCents: summary.advanceCents,
      advanceYuan: summary.advanceYuan,
      note: d.note || '',
      price: d.price || 4,
      couponId: d.couponId || '',
    });
    this.localize();
    this.initAddress();
    this.loadCoupons();
  },

  onShow() {
    this.localize();
    // Coming back from editing the chosen address: use its saved details (e.g. a newly added phone).
    const saved = this.data.routeId && savedRoutes.list().find(x => x.id === this.data.routeId);
    if (saved) return this.applyRoute(saved);
    this.refreshAddressView();
    this.recalcCheckout();
  },

  localize() {
    const zh = store.get().language !== 'en';
    const st = nm.shopText(this.data.shop, zh);
    const cart = (this.data.cart || []).map(x => ({
      ...x,
      displayName: zh ? x.name : (x.nameEn || x.name),
      displaySpecText: zh ? (x.specText || '') : (x.specTextEn || x.specText || ''),
    }));
    this.setData({
      zh,
      shopDisplayName: st.name,
      shopDisplayAddress: st.address,
      cart,
    });
    if (wx.setNavigationBarTitle) {
      wx.setNavigationBarTitle({ title: zh ? '确认订单' : 'Checkout' });
    }
  },

  backToMenu() {
    if (getCurrentPages().length > 1) wx.navigateBack({ delta: 1 });
    else wx.redirectTo({ url: '/pages/night-market/index' });
  },

  initAddress() {
    const rs = savedRoutes.list();
    const p = store.get().profile || {};
    this.setData({ owner: p.name || '', phone: p.phone || '' });
    const def = rs.find(x => x.default) || rs[0];
    if (def) this.applyRoute(def);
    else this.refreshAddressView();
  },

  applyRoute(r) {
    const a = savedRoutes.normalize(r);
    this.setData({
      routeId: a.id,
      routeName: a.name,
      dorm: a.dorm,
      room: a.room,
      area: a.area,
      dormGender: a.dormGender,
      recipientGender: a.recipientGender,
      floor: a.destinationType === 'place' ? 0 : (require('../../utils/campus').floorOfRoom(a.room) || Number(a.floor) || 0),
      owner: a.owner,
      phone: a.phone,
      dropNote: a.dropNote,
      dropMode: a.dropMode,
      destinationType: a.destinationType,
      deliveryAddress: a.deliveryAddress,
    });
    this.refreshAddressView();
    this.recalcCheckout();
  },

  refreshAddressView() {
    const lang = this.data.zh ? 'zh' : 'en';
    const rs = savedRoutes.list();
    if (this.data.routeId && !rs.some(x => x.id === this.data.routeId)) {
      const next = rs.find(x => x.default) || rs[0];
      if (next) return this.applyRoute(next);
      this.setData({ routeId: '', dorm: '', room: '', deliveryAddress: '' });
    }
    const addrCards = rs.map(x => ({
      id: x.id,
      dorm: x.destinationType !== 'place',
      label: x.destinationType === 'place'
        ? (x.name || (this.data.zh ? '其他地址' : 'Other address'))
        : (x.name && !['My dorm', '我的宿舍'].includes(x.name) ? x.name : (this.data.zh ? '我的宿舍' : 'My dorm')),
      default: x.default,
      place: x.destinationType === 'place'
        ? x.deliveryAddress
        : savedRoutes.dormLabel(x.dorm, lang) + (x.room ? ' ' + x.room : '') + (x.owner ? ' · ' + x.owner : ''),
    }));
    const a = this.data;
    let addressReady = false;
    let addressProblem = '';
    try {
      savedRoutes.validate(savedRoutes.normalize({ ...a, id: a.routeId, station: 'Night market' }));
      addressReady = true;
    } catch (e) {
      addressProblem = a.routeId ? addressProblemText((e && e.message) || '', this.data.zh) : '';
    }
    this.setData({
      addrCards,
      addressReady,
      addressProblem,
      phoneDisplay: savedRoutes.formatPhone(a.phone),
      destinationDisplay: a.destinationType === 'place'
        ? a.deliveryAddress
        : (a.dorm || '') + ' · ' + (a.room || '—') + (this.data.zh ? ' 室' : ''),
    });
  },

  chooseAddress(e) {
    const r = savedRoutes.list().find(x => x.id === e.currentTarget.dataset.id);
    if (r) this.applyRoute(r);
  },

  addAddress() {
    nav.navigateTo({
      url: '/pages/address-add/index',
      events: { routeApplied: r => this.applyRoute(r) },
    });
  },

  addOtherAddress() {
    nav.navigateTo({
      url: '/pages/address-add/index?type=place',
      events: { routeApplied: r => this.applyRoute(r) },
    });
  },

  toggleEscrow() {
    this.setData({ escrowOpen: !this.data.escrowOpen });
  },

  // Open the chosen address so its missing detail (name, phone, room) can be filled in.
  fixAddress() {
    const id = this.data.routeId;
    if (!id) return this.addAddress();
    nav.navigateTo({
      url: '/pages/address-edit/index?id=' + encodeURIComponent(id),
      events: { routeApplied: r => this.applyRoute(r) },
    });
  },

  manageAddress() {
    nav.navigateTo({
      url: '/pages/address/index?pick=1&selected=' + encodeURIComponent(this.data.routeId || ''),
      events: { routeApplied: r => this.applyRoute(r) },
    });
  },

  onNoteInput(e) {
    const note = e.detail.value || '';
    draft.setCheckoutDraft({ note });
    this.setData({ note });
  },

  addNoteChip(e) {
    const t = String(e.currentTarget.dataset.text || '');
    const cur = String(this.data.note || '').trim();
    if (!t || cur.includes(t)) return;
    const note = (cur ? cur + (this.data.zh ? '，' : ', ') : '') + t;
    const trimmed = note.slice(0, 180);
    draft.setCheckoutDraft({ note: trimmed });
    this.setData({ note: trimmed });
  },

  changePrice(e) {
    const delta = Number(e.currentTarget.dataset.delta);
    const price = Math.min(50, Math.max(4, (Number(this.data.price) || 4) + delta));
    draft.setCheckoutDraft({ price });
    this.setData({ price }, () => this.recalcCheckout());
  },

  surcharge() {
    if (tc.isTaicang() || this.data.destinationType === 'place') return 0;
    const campus = require('../../utils/campus');
    const ar = (campus.areaOfBuilding(this.data.dorm) || {}).id;
    const f = campus.floorOfRoom(this.data.room) || Number(this.data.floor) || 0;
    return campus.highFloor(ar, f, this.data.dorm) ? 1 : 0;
  },

  async loadCoupons() {
    try {
      const state = store.get();
      if (state.profile && state.profile.onboarded) await orders.act('rewardsInit');
    } catch (_) {}
    this.recalcCheckout();
  },

  openCoupons() {
    nav.navigateTo({
      url: '/pages/coupon-pick/index?amount=' + Number(this.data.price || 4) + '&fee=0&selected=' + encodeURIComponent(this.data.couponId || ''),
      events: {
        couponPicked: id => {
          this.couponManual = true;
          draft.setCheckoutDraft({ couponId: id });
          this.setData({ couponId: id }, () => this.recalcCheckout());
        },
      },
    });
  },

  recalcCheckout() {
    const base = Number(this.data.price) || 4;
    const extra = this.surcharge();
    const raw = rewards.quote(this.couponManual ? this.data.couponId : null, base, 0);
    const disc = Number(raw.discount || 0);
    const runnerFeeCents = Math.round((base + extra) * 100);
    const runnerNetCents = Math.max(0, runnerFeeCents - Math.round(disc * 100));
    const advanceCents = Number(this.data.advanceCents) || 0;
    const totalPayableCents = runnerNetCents + advanceCents;
    this.setData({
      coupons: raw.coupons || [],
      couponId: raw.couponId || '',
      discount: disc.toFixed(2),
      baseFee: base.toFixed(2),
      floorFee: extra,
      runnerFeeYuan: nm.yuan(runnerFeeCents),
      runnerFeeNet: nm.yuan(runnerNetCents),
      totalPayable: nm.yuan(totalPayableCents),
    });
  },

  async submitOrder() {
    if (this.data.posting) return;
    if (!this.data.cartCount || !this.data.shop) {
      return ui.toast(this.data.zh ? '请先选择菜品' : 'Please select dishes first');
    }
    if (!this.data.addressReady) {
      // Say what is missing and open that address to fix it (or add one if there is none).
      if (this.data.routeId && this.data.addressProblem) {
        ui.toast(this.data.addressProblem);
        return this.fixAddress();
      }
      ui.toast(this.data.zh ? '请先添加收货地址' : 'Add a delivery address first');
      return this.addAddress();
    }
    this.setData({ posting: true });
    try {
      const a = this.data;
      const route = savedRoutes.list().find(x => x.id === a.routeId);
      const nightItems = (a.cart || []).map(item => ({
        dish_id: item.dishId,
        qty: item.qty,
        specs: item.specs || [],
      }));
      const data = {
        category: 'takeout',
        night: true,
        purchaseStatus: 'needs_purchase',
        nightShopId: a.shop.id,
        nightItems,
        shop: a.shop.name,
        station: [a.shop.name, a.shop.stallAddress].filter(Boolean).join(' · '),
        owner: a.owner,
        phone: a.phone,
        dorm: a.dorm,
        room: a.room,
        area: a.area,
        dormGender: a.dormGender,
        recipientGender: a.recipientGender,
        floor: a.destinationType === 'place' ? 0 : (require('../../utils/campus').floorOfRoom(a.room) || Number(a.floor) || 0),
        destinationType: a.destinationType,
        deliveryAddress: a.deliveryAddress,
        placeName: a.destinationType === 'place' ? ((route && route.name) || '') : '',
        dropNote: a.dropNote,
        note: String(a.note || '').trim(),
        price: a.price,
        bags: 1,
        arrived: true,
      };
      const r = await orders.act('create', { data, couponId: a.couponId || '' });
      draft.clearCart();
      // Back from the posted order goes to the Jobs hall, not to the stall menu underneath.
      const url = '/pages/request/index?celebrate=1&id=' + encodeURIComponent(r.id);
      wx.reLaunch({ url: '/pages/jobs/index', success: () => wx.navigateTo({ url }) });
    } catch (e) {
      ui.toast(e);
    } finally {
      this.setData({ posting: false });
    }
  },
});
