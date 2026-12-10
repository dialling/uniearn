const nm = require('./api');
const draft = require('./draft');
const store = require('../../utils/store');
const ui = require('../../utils/ui');
const nav = require('../../utils/nav');

const ALL_KEY = '__all__';

function cartKey(dishId, specs) {
  const names = (specs || []).map(x => (typeof x === 'string' ? x : (x.group + ':' + (x.options || []).join(',')))).join('|');
  return dishId + '::' + names;
}

Page({
  data: {
    ...require('../../utils/motion').data(),
    zh: true,
    shop: null,
    shopDisplayName: '',
    shopDisplayAddress: '',
    shopDisplayHours: '',
    dishes: [],
    categories: [],
    activeCategory: ALL_KEY,
    dishQuery: '',
    visibleDishes: [],
    menuLoading: true,
    menuError: '',
    cart: [],
    cartCount: 0,
    foodYuan: '0.00',
    packingFeeCents: 0,
    packingFeeYuan: '0.00',
    cartOpen: false,
    specDish: null,
    specDishTitle: '',
    specGroups: [],
    specQty: 1,
    specUnitYuan: '0.00',
    specLineYuan: '0.00',
  },

  onLoad(o = {}) {
    const id = Number(o.shopId) || draft.get().shopId;
    this._shopId = id;
    const d = draft.get();
    if (d.shop && d.shop.id === id) {
      this.setData({ shop: d.shop, cart: d.cart || [] });
    }
    this.localize();
    this.reloadMenu();
  },

  onShow() {
    const d = draft.get();
    if (d.shopId === this._shopId) {
      this.setData({ cart: d.cart || [] });
    }
    this.localize();
  },

  buildCategories(shop, zh) {
    const list = [{ key: ALL_KEY, label: zh ? '全部' : 'All' }];
    const catsEn = (shop && shop.categoriesEn) || {};
    for (const c of ((shop && shop.categories) || []).filter(Boolean)) {
      list.push({ key: c, label: zh ? c : (catsEn[c] || c) });
    }
    return list;
  },

  localize() {
    const zh = store.get().language !== 'en';
    const shop = this.data.shop;
    const st = nm.shopText(shop, zh);
    const categories = shop ? this.buildCategories(shop, zh) : this.data.categories;
    const activeCategory = categories.some(c => c.key === this.data.activeCategory) ? this.data.activeCategory : ALL_KEY;
    const patch = {
      zh,
      shopDisplayName: st.name,
      shopDisplayAddress: st.address,
      shopDisplayHours: st.hours,
      categories,
      activeCategory,
    };
    if (this.data.specDish) {
      patch.specDishTitle = nm.dishText(this.data.specDish, zh).name;
      patch.specGroups = (this.data.specGroups || []).map(g => ({
        ...g,
        displayName: zh ? g.name : (g.nameEn || g.name),
        options: (g.options || []).map(o => ({
          ...o,
          displayName: zh ? o.name : (o.nameEn || o.name),
        })),
      }));
    }
    this.setData(patch, () => this.syncCartAndMenu());
    if (wx.setNavigationBarTitle) {
      wx.setNavigationBarTitle({ title: st.name || (zh ? '选择菜品' : 'Menu') });
    }
  },

  backToShops() {
    if (getCurrentPages().length > 1) wx.navigateBack({ delta: 1 });
    else wx.redirectTo({ url: '/pages/night-market/index' });
  },

  async reloadMenu() {
    if (!this._shopId) return this.backToShops();
    this.setData({ menuLoading: true, menuError: '' });
    try {
      const { shop, dishes } = await nm.getShopMenu(this._shopId);
      draft.setShop(shop);
      const zh = store.get().language !== 'en';
      const st = nm.shopText(shop, zh);
      const categories = this.buildCategories(shop, zh);
      this.setData({
        zh,
        shop,
        shopDisplayName: st.name,
        shopDisplayAddress: st.address,
        shopDisplayHours: st.hours,
        dishes,
        categories,
        activeCategory: ALL_KEY,
        cart: draft.get().cart || [],
        menuLoading: false,
      }, () => {
        if (wx.setNavigationBarTitle) {
          wx.setNavigationBarTitle({ title: st.name || (zh ? '选择菜品' : 'Menu') });
        }
        this.syncCartAndMenu();
      });
    } catch (e) {
      this.setData({ menuLoading: false, menuError: (e && e.message) || (this.data.zh ? '菜单加载失败' : 'Could not load menu') });
    }
  },

  pickCategory(e) {
    const key = e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.cat;
    if (!key) return;
    this.setData({ activeCategory: key }, () => this.syncCartAndMenu());
  },

  onDishSearch(e) {
    this.setData({ dishQuery: e.detail.value || '' }, () => this.syncCartAndMenu());
  },

  clearDishSearch() {
    this.setData({ dishQuery: '' }, () => this.syncCartAndMenu());
  },

  syncCartAndMenu() {
    const zh = this.data.zh;
    const shop = this.data.shop;
    const cart = (this.data.cart || []).filter(x => Number(x.qty) > 0).map(x => ({
      ...x,
      displayName: zh ? x.name : (x.nameEn || x.name),
      displaySpecText: zh ? (x.specText || '') : (x.specTextEn || x.specText || ''),
      subtotalYuan: nm.yuan(Math.round(Number(x.priceCents) || 0) * Number(x.qty || 0)),
    }));
    draft.setCart(cart);
    const qtyByDish = {};
    for (const item of cart) qtyByDish[item.dishId] = (qtyByDish[item.dishId] || 0) + item.qty;

    const q = String(this.data.dishQuery || '').trim().toLowerCase();
    const cat = this.data.activeCategory;
    const visibleDishes = (this.data.dishes || [])
      .filter(d => {
        if (q) {
          return d.name.toLowerCase().includes(q) ||
            (d.nameEn || '').toLowerCase().includes(q) ||
            d.description.toLowerCase().includes(q) ||
            (d.descriptionEn || '').toLowerCase().includes(q);
        }
        return !cat || cat === ALL_KEY || d.category === cat;
      })
      .map(d => {
        const dt = nm.dishText(d, zh);
        return {
          ...d,
          displayName: dt.name,
          displayDesc: dt.desc,
          hasSpecs: nm.dishGroups(shop, d).length > 0,
          cartQty: qtyByDish[d.id] || 0,
        };
      });

    const summary = nm.cartSummary(cart, shop);
    this.setData({
      cart,
      visibleDishes,
      cartCount: summary.itemCount,
      foodYuan: summary.foodYuan,
      packingFeeCents: summary.packingFeeCents,
      packingFeeYuan: summary.packingFeeYuan,
      ...(summary.itemCount === 0 ? { cartOpen: false } : {}),
    });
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
        nameEn: dish.nameEn || dish.name,
        priceCents: dish.priceCents,
        specs: [],
        specText: '',
        specTextEn: '',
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
    const zh = this.data.zh;
    const groups = nm.dishGroups(this.data.shop, dish).map(g => ({
      ...g,
      displayName: zh ? g.name : (g.nameEn || g.name),
      options: (g.options || []).map((o, i) => ({
        ...o,
        displayName: zh ? o.name : (o.nameEn || o.name),
        priceText: nm.yuan(o.price_cents).replace(/\.00$/, ''),
        selected: g.required && i === 0,
      })),
    }));
    this.setData({
      specDish: dish,
      specDishTitle: nm.dishText(dish, zh).name,
      specGroups: groups,
      specQty: 1,
    }, () => this.recalcSpecPrice());
  },

  closeSpecPicker() {
    this.setData({ specDish: null, specDishTitle: '', specGroups: [] });
  },

  toggleSpecOption(e) {
    const gi = Number(e.currentTarget.dataset.gi);
    const optName = e.currentTarget.dataset.opt;
    const zh = this.data.zh;
    const groups = (this.data.specGroups || []).map((g, idx) => {
      if (idx !== gi) return g;
      const label = g.displayName || g.name;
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
        ui.toast(zh ? `${label}最多选 ${g.max} 项` : `Pick up to ${g.max} for ${label}`);
        return g;
      }
      if (target.selected && g.required && curCount <= (g.min || 1)) {
        ui.toast(zh ? `${label}至少选 ${g.min || 1} 项` : `Pick at least ${g.min || 1} for ${label}`);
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
    const zh = this.data.zh;
    const specs = [];
    const labelsZh = [];
    const labelsEn = [];
    let extra = 0;
    for (const g of (this.data.specGroups || [])) {
      const chosen = (g.options || []).filter(o => o.selected);
      if (g.required && chosen.length < (g.min || 1)) {
        ui.toast(zh ? `请选择${g.name}` : `Choose ${g.nameEn || g.name}`);
        return;
      }
      if (chosen.length) {
        specs.push({ group: g.name, options: chosen.map(o => o.name) });
        for (const o of chosen) {
          extra += Number(o.price_cents) || 0;
          labelsZh.push(o.price_cents > 0 ? `${o.name}(+¥${o.priceText})` : o.name);
          const enName = o.nameEn || o.name;
          labelsEn.push(o.price_cents > 0 ? `${enName} (+¥${o.priceText})` : enName);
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
        nameEn: dish.nameEn || dish.name,
        priceCents,
        specs,
        specText: labelsZh.join(' / '),
        specTextEn: labelsEn.join(' / '),
        qty: this.data.specQty || 1,
      });
    }
    this.setData({ cart, specDish: null, specDishTitle: '', specGroups: [] }, () => this.syncCartAndMenu());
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
    draft.setShop(this.data.shop);
    draft.setCart(this.data.cart);
    nav.navigateTo({ url: '/pages/night-market/checkout' });
  },
});
