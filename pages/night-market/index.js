const nm = require('./api');
const store = require('../../utils/store');
const orders = require('../../utils/orders');
const rewards = require('../../utils/rewards');
const savedRoutes = require('../../utils/saved-routes');
const ui = require('../../utils/ui');
const tc = require('../../utils/taicang-campus');

function cartKey(dishId, specs) {
  const names = (specs || []).map(x => (typeof x === 'string' ? x : (x.group + ':' + (x.options || []).join(',')))).join('|');
  return dishId + '::' + names;
}

Page({
  data: {
    ...require('../../utils/motion').data(),
    zh: true,
    step: 'shops', // 'shops' | 'menu' | 'checkout'
    shops: [],
    filteredShops: [],
    shopQuery: '',
    shopsLoading: true,
    shopsError: '',

    shop: null,
    dishes: [],
    categories: [],
    activeCategory: '',
    dishQuery: '',
    visibleDishes: [],
    menuLoading: false,
    menuError: '',

    cart: [],
    cartCount: 0,
    foodCents: 0,
    foodYuan: '0.00',
    packingFeeCents: 0,
    packingFeeYuan: '0.00',
    advanceCents: 0,
    advanceYuan: '0.00',
    cartOpen: false,

    specDish: null,
    specGroups: [],
    specQty: 1,
    specUnitYuan: '0.00',
    specLineYuan: '0.00',

    // Checkout state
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

  onLoad(o = {}) {
    if (tc.isTaicang()) {
      wx.redirectTo({ url: '/pages/takeaway/index' });
      return;
    }
    this.couponManual = !!o.coupon;
    if (o.coupon) this.setData({ couponId: o.coupon });
    this.localize();
    this.initAddress();
    this.loadShops();
    if (o.shopId) this.openShop({ currentTarget: { dataset: { id: Number(o.shopId) } } });
  },

  onShow() {
    this.localize();
    this.refreshAddressView();
    if (this.data.step === 'checkout') this.recalcCheckout();
  },

  localize() {
    const zh = store.get().language !== 'en';
    this.setData({ zh });
    if (wx.setNavigationBarTitle) {
      wx.setNavigationBarTitle({ title: zh ? '夜市代买' : 'Night market' });
    }
  },

  goTakeaway() {
    wx.redirectTo({ url: '/pages/takeaway/index?coupon=' + encodeURIComponent(this.data.couponId || '') });
  },

  goParcels() {
    wx.redirectTo({ url: '/pages/create/index?mode=request&category=parcel&coupon=' + encodeURIComponent(this.data.couponId || '') });
  },

  goCustomNightOrder() {
    wx.redirectTo({ url: '/pages/takeaway/index?night=1&coupon=' + encodeURIComponent(this.data.couponId || '') });
  },

  async loadShops() {
    this.setData({ shopsLoading: true, shopsError: '' });
    try {
      const shops = await nm.listShops();
      this.setData({ shops, shopsLoading: false }, () => this.filterShops());
    } catch (e) {
      this.setData({ shopsLoading: false, shopsError: (e && e.message) || (this.data.zh ? '加载失败，请重试' : 'Could not load stalls') });
    }
  },

  onShopSearch(e) {
    this.setData({ shopQuery: e.detail.value || '' }, () => this.filterShops());
  },

  clearShopSearch() {
    this.setData({ shopQuery: '' }, () => this.filterShops());
  },

  filterShops() {
    const q = String(this.data.shopQuery || '').trim().toLowerCase();
    const list = (this.data.shops || []).filter(s =>
      !q ||
      s.name.toLowerCase().includes(q) ||
      s.stallAddress.toLowerCase().includes(q) ||
      s.intro.toLowerCase().includes(q)
    );
    this.setData({ filteredShops: list });
  },

  async openShop(e) {
    const id = Number(e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.id);
    if (!id) return;
    const hit = (this.data.shops || []).find(s => s.id === id);
    if (hit && !hit.isOpen && !hit.onSaleCount) {
      ui.toast(this.data.zh ? '该店铺当前休息中，暂未上架菜品' : 'This stall is closed with no dishes listed yet');
      return;
    }
    this._currentShopId = id;
    const sameShop = this.data.shop && this.data.shop.id === id;
    this.setData({
      step: 'menu',
      menuLoading: true,
      menuError: '',
      dishQuery: '',
      ...(sameShop ? {} : { cart: [], cartOpen: false }),
    });
    await this.reloadMenu();
  },

  async reloadMenu() {
    if (!this._currentShopId) return;
    this.setData({ menuLoading: true, menuError: '' });
    try {
      const { shop, dishes } = await nm.getShopMenu(this._currentShopId);
      const allLabel = this.data.zh ? '全部' : 'All';
      const cats = [allLabel].concat((shop.categories || []).filter(Boolean));
      this.setData({
        shop,
        dishes,
        categories: cats,
        activeCategory: cats[0],
        menuLoading: false,
      });
      this.syncCartAndMenu();
    } catch (e) {
      this.setData({ menuLoading: false, menuError: (e && e.message) || (this.data.zh ? '菜单加载失败' : 'Could not load menu') });
    }
  },

  backToShops() {
    this.setData({ step: 'shops', cartOpen: false, specDish: null });
  },

  pickCategory(e) {
    this.setData({ activeCategory: e.currentTarget.dataset.cat }, () => this.syncCartAndMenu());
  },

  onDishSearch(e) {
    this.setData({ dishQuery: e.detail.value || '' }, () => this.syncCartAndMenu());
  },

  clearDishSearch() {
    this.setData({ dishQuery: '' }, () => this.syncCartAndMenu());
  },

  syncCartAndMenu() {
    const shop = this.data.shop;
    const cart = (this.data.cart || []).filter(x => Number(x.qty) > 0).map(x => ({
      ...x,
      subtotalYuan: nm.yuan(Math.round(Number(x.priceCents) || 0) * Number(x.qty || 0)),
    }));
    const qtyByDish = {};
    for (const item of cart) qtyByDish[item.dishId] = (qtyByDish[item.dishId] || 0) + item.qty;

    const q = String(this.data.dishQuery || '').trim().toLowerCase();
    const allLabel = this.data.zh ? '全部' : 'All';
    const cat = this.data.activeCategory;
    const visibleDishes = (this.data.dishes || [])
      .filter(d => {
        if (q) return d.name.toLowerCase().includes(q) || d.description.toLowerCase().includes(q);
        return !cat || cat === allLabel || d.category === cat;
      })
      .map(d => ({
        ...d,
        hasSpecs: nm.dishGroups(shop, d).length > 0,
        cartQty: qtyByDish[d.id] || 0,
      }));

    const summary = nm.cartSummary(cart, shop);
    this.setData({
      cart,
      visibleDishes,
      cartCount: summary.itemCount,
      foodCents: summary.foodCents,
      foodYuan: summary.foodYuan,
      packingFeeCents: summary.packingFeeCents,
      packingFeeYuan: summary.packingFeeYuan,
      advanceCents: summary.advanceCents,
      advanceYuan: summary.advanceYuan,
      ...(summary.itemCount === 0 ? { cartOpen: false } : {}),
    });
    if (this.data.step === 'checkout') this.recalcCheckout();
  },

  quickStep(e) {
    if (this.data.shop && !this.data.shop.isOpen) {
      return ui.toast(this.data.zh ? '当前休息中，暂不可下单' : 'Currently closed');
    }
    const id = Number(e.currentTarget.dataset.id);
    const delta = Number(e.currentTarget.dataset.delta);
    const dish = (this.data.dishes || []).find(d => d.id === id);
    if (!dish || !dish.onSale) return;
    const key = cartKey(dish.id, []);
    const cart = (this.data.cart || []).slice();
    const idx = cart.findIndex(x => x.key === key);
    if (idx >= 0) {
      const next = cart[idx].qty + delta;
      if (next <= 0) cart.splice(idx, 1);
      else cart[idx] = { ...cart[idx], qty: Math.min(99, next) };
    } else if (delta > 0) {
      cart.push({
        key,
        dishId: dish.id,
        name: dish.name,
        priceCents: dish.priceCents,
        specs: [],
        specText: '',
        qty: 1,
      });
    }
    this.setData({ cart }, () => this.syncCartAndMenu());
  },

  openSpecPicker(e) {
    if (this.data.shop && !this.data.shop.isOpen) {
      return ui.toast(this.data.zh ? '当前休息中，暂不可下单' : 'Currently closed');
    }
    const id = Number(e.currentTarget.dataset.id);
    const dish = (this.data.dishes || []).find(d => d.id === id);
    if (!dish || !dish.onSale) return;
    const groups = nm.dishGroups(this.data.shop, dish).map(g => ({
      ...g,
      options: (g.options || []).map((o, i) => ({
        ...o,
        priceText: nm.yuan(o.price_cents).replace(/\.00$/, ''),
        selected: g.required && i === 0,
      })),
    }));
    this.setData({ specDish: dish, specGroups: groups, specQty: 1 }, () => this.recalcSpecPrice());
  },

  closeSpecPicker() {
    this.setData({ specDish: null, specGroups: [] });
  },

  toggleSpecOption(e) {
    const gi = Number(e.currentTarget.dataset.gi);
    const optName = e.currentTarget.dataset.opt;
    const groups = (this.data.specGroups || []).map((g, idx) => {
      if (idx !== gi) return g;
      const curCount = g.options.filter(o => o.selected).length;
      if (g.max === 1) {
        return {
          ...g,
          options: g.options.map(o => ({
            ...o,
            selected: o.name === optName ? (g.required ? true : !o.selected) : false,
          })),
        };
      }
      const target = g.options.find(o => o.name === optName);
      if (!target) return g;
      if (!target.selected && curCount >= g.max) {
        ui.toast(this.data.zh ? `${g.name}最多选 ${g.max} 项` : `Pick up to ${g.max} for ${g.name}`);
        return g;
      }
      if (target.selected && g.required && curCount <= (g.min || 1)) {
        ui.toast(this.data.zh ? `${g.name}至少选 ${g.min || 1} 项` : `Pick at least ${g.min || 1} for ${g.name}`);
        return g;
      }
      return {
        ...g,
        options: g.options.map(o => (o.name === optName ? { ...o, selected: !o.selected } : o)),
      };
    });
    this.setData({ specGroups: groups }, () => this.recalcSpecPrice());
  },

  changeSpecQty(e) {
    const delta = Number(e.currentTarget.dataset.delta);
    this.setData({ specQty: Math.max(1, Math.min(99, (this.data.specQty || 1) + delta)) }, () => this.recalcSpecPrice());
  },

  recalcSpecPrice() {
    const dish = this.data.specDish;
    if (!dish) return;
    let extra = 0;
    for (const g of (this.data.specGroups || [])) {
      for (const o of (g.options || [])) {
        if (o.selected) extra += Number(o.price_cents) || 0;
      }
    }
    const unit = dish.priceCents + extra;
    this.setData({
      specUnitYuan: nm.yuan(unit),
      specLineYuan: nm.yuan(unit * (this.data.specQty || 1)),
    });
  },

  confirmSpecAdd() {
    const dish = this.data.specDish;
    if (!dish) return;
    const specs = [];
    const labels = [];
    let extra = 0;
    for (const g of (this.data.specGroups || [])) {
      const chosen = (g.options || []).filter(o => o.selected);
      if (g.required && chosen.length < (g.min || 1)) {
        ui.toast(this.data.zh ? `请选择${g.name}` : `Choose ${g.name}`);
        return;
      }
      if (chosen.length) {
        specs.push({ group: g.name, options: chosen.map(o => o.name) });
        for (const o of chosen) {
          extra += Number(o.price_cents) || 0;
          labels.push(o.price_cents > 0 ? `${o.name}(+¥${o.priceText})` : o.name);
        }
      }
    }
    const priceCents = dish.priceCents + extra;
    const key = cartKey(dish.id, specs);
    const cart = (this.data.cart || []).slice();
    const idx = cart.findIndex(x => x.key === key);
    if (idx >= 0) {
      cart[idx] = { ...cart[idx], qty: Math.min(99, cart[idx].qty + (this.data.specQty || 1)) };
    } else {
      cart.push({
        key,
        dishId: dish.id,
        name: dish.name,
        priceCents,
        specs,
        specText: labels.join(' / '),
        qty: this.data.specQty || 1,
      });
    }
    this.setData({ cart, specDish: null, specGroups: [] }, () => this.syncCartAndMenu());
  },

  toggleCartDrawer() {
    if (this.data.cartCount > 0) this.setData({ cartOpen: !this.data.cartOpen });
  },

  closeCartDrawer() {
    this.setData({ cartOpen: false });
  },

  stepCartItem(e) {
    const key = e.currentTarget.dataset.key;
    const delta = Number(e.currentTarget.dataset.delta);
    const cart = (this.data.cart || []).slice();
    const idx = cart.findIndex(x => x.key === key);
    if (idx < 0) return;
    const next = cart[idx].qty + delta;
    if (next <= 0) cart.splice(idx, 1);
    else cart[idx] = { ...cart[idx], qty: Math.min(99, next) };
    this.setData({ cart }, () => this.syncCartAndMenu());
  },

  clearCart() {
    this.setData({ cart: [], cartOpen: false }, () => this.syncCartAndMenu());
  },

  goCheckout() {
    if (this.data.shop && !this.data.shop.isOpen) {
      return ui.toast(this.data.zh ? '当前休息中，暂不可下单' : 'Currently closed');
    }
    if (!this.data.cartCount) return;
    this.setData({ step: 'checkout', cartOpen: false });
    this.refreshAddressView();
    this.loadCoupons();
    this.recalcCheckout();
    if (wx.pageScrollTo) wx.pageScrollTo({ scrollTop: 0, duration: 0 });
  },

  backToMenu() {
    this.setData({ step: 'menu' });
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
      floor: Number(a.floor) || 0,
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
    try {
      savedRoutes.validate(savedRoutes.normalize({ ...a, id: a.routeId, station: 'Night market' }));
      addressReady = true;
    } catch (_) {}
    this.setData({
      addrCards,
      addressReady,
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
    require('../../utils/nav').navigateTo({
      url: '/pages/address-add/index',
      events: { routeApplied: r => this.applyRoute(r) },
    });
  },

  addOtherAddress() {
    require('../../utils/nav').navigateTo({
      url: '/pages/address-add/index?type=place',
      events: { routeApplied: r => this.applyRoute(r) },
    });
  },

  manageAddress() {
    require('../../utils/nav').navigateTo({
      url: '/pages/address/index?pick=1&selected=' + encodeURIComponent(this.data.routeId || ''),
      events: { routeApplied: r => this.applyRoute(r) },
    });
  },

  onNoteInput(e) {
    this.setData({ note: e.detail.value || '' });
  },

  addNoteChip(e) {
    const t = String(e.currentTarget.dataset.text || '');
    const cur = String(this.data.note || '').trim();
    if (!t || cur.includes(t)) return;
    const v = (cur ? cur + (this.data.zh ? '，' : ', ') : '') + t;
    this.setData({ note: v.slice(0, 180) });
  },

  changePrice(e) {
    const delta = Number(e.currentTarget.dataset.delta);
    const price = Math.min(50, Math.max(4, (Number(this.data.price) || 4) + delta));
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
    require('../../utils/nav').navigateTo({
      url: '/pages/coupon-pick/index?amount=' + Number(this.data.price || 4) + '&fee=0&selected=' + encodeURIComponent(this.data.couponId || ''),
      events: {
        couponPicked: id => {
          this.couponManual = true;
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
      ui.toast(this.data.zh ? '请先添加或选择收货地址' : 'Add a delivery address first');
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
        floor: a.floor,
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
      wx.redirectTo({ url: '/pages/request/index?celebrate=1&id=' + encodeURIComponent(r.id) });
    } catch (e) {
      ui.toast(e);
    } finally {
      this.setData({ posting: false });
    }
  },
});
