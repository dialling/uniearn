// 夜市代买分包内共享状态（店铺列表 → 选菜 → 结算页之间无损传递购物车与优惠券）
const state = {
  shopId: 0,
  shop: null,
  cart: [],
  couponId: '',
  note: '',
  price: 4,
};

function get() {
  return state;
}

function setShop(shop) {
  const nextId = Number(shop && shop.id) || 0;
  if (nextId && nextId !== state.shopId) {
    state.cart = [];
    state.note = '';
  }
  state.shopId = nextId;
  state.shop = shop || null;
}

function setCart(cart) {
  state.cart = Array.isArray(cart) ? cart.slice() : [];
}

function setCoupon(couponId) {
  state.couponId = String(couponId || '');
}

function setCheckoutDraft(patch) {
  if (!patch || typeof patch !== 'object') return;
  if ('note' in patch) state.note = String(patch.note || '');
  if ('price' in patch) state.price = Number(patch.price) || 4;
  if ('couponId' in patch) state.couponId = String(patch.couponId || '');
}

function clearCart() {
  state.cart = [];
  state.note = '';
}

module.exports = { get, setShop, setCart, setCoupon, setCheckoutDraft, clearCart };
