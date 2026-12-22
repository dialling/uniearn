// 合并版订单通道：把 Uniearn 的 orders.act 映射到西浦跑（XP）的 HTTP 接口。
// 价格由 XP 服务端统一计算（3 元/单，文星 3 楼及以上 +1），客户端只传地址与类型。
const api = require('./api'), store = require('./store'), campus = require('./campus'), tc = require('./taicang-campus');
const TYPE = { takeout: 'food', parcel: 'express', task: 'other' };
const AREAS = { wenyuan: '文缘', wenxing: '文星', wencui: '文萃', wenhui: '文荟', bafei: '芭菲', 'tc-dorm': '太仓宿舍区' };
const AREA_ID = Object.fromEntries(Object.entries(AREAS).map(([id, zh]) => [zh, id]));
const STATION_FROM_ZH = Object.fromEntries(campus.STATIONS.map(x => [x.zh, x.value]));

function splitDorm(text) {
  const s = String(text || '').trim();
  const tcList = tc.buildings ? tc.buildings() : [];
  const tcBld = tcList.find(b => s.includes(b)) || (() => {
    const m = s.match(/\bBuilding\s*([1-7])\b/i);
    return m ? (m[1] + '号楼') : '';
  })();
  if (tcBld && !s.includes('青草巷')) {
    const idx = s.includes(tcBld) ? s.indexOf(tcBld) + tcBld.length : ((s.match(/\bBuilding\s*[1-7]\b/i) || {}).index || 0) + ((s.match(/\bBuilding\s*[1-7]\b/i) || [''])[0].length);
    const room = s.slice(idx).replace(/^[\s·,，-]+/, '').trim();
    const floor = Number((s.match(/(\d{1,2})\s*楼/) || [])[1]) || 0;
    return { place: false, area: AREAS['tc-dorm'], floor, dorm: tcBld, room };
  }
  const bafei = campus.buildingsOf('bafei').find(b => s.includes(b)) || '';
  const area = bafei ? AREAS.bafei : Object.values(AREAS).find(a => s.includes(a)) || '';
  const floor = Number((s.match(/(\d{1,2})\s*楼/) || [])[1]) || 0;
  const b = s.toUpperCase().match(/(?:^|[^A-Z0-9])([A-D]\d{2})(?=[^0-9]|$)/);
  const building = b && campus.isBuilding(b[1]) ? b[1] : '';
  if (!area && !building) return { place: true, address: /^接单后可见$/.test(s) ? '' : s };
  let room = '';
  if (building) room = s.slice(s.toUpperCase().indexOf(building, b.index) + building.length).trim();
  else if (bafei) room = s.slice(s.indexOf(bafei) + bafei.length).trim();
  else if (area === '芭菲') room = s.replace(/^芭菲/, '').replace(/\d{1,2}\s*楼/, '').trim();
  return { place: false, area, floor, dorm: building || bafei || (area === '芭菲' ? '芭菲' : ''), room };
}
function nick(name) {
  const en = (store.get() || {}).language === 'en';
  const s = String(name || '');
  return en ? s.replace(/^微信用户\s*(\d*)$/, (_, n) => 'WeChat user' + (n ? ' ' + n : '')) : s;
}

function isEn() { return (store.get() || {}).language === 'en'; }
function say(zh, en) { return isEn() ? en : zh; }
// 服务端错误只带中文 message；英文界面按错误码换成英文，中文界面保留服务端原文。
const ERROR_EN = {
  TRIP_CLOSED: 'This trip has stopped taking orders. Go back and edit your order.',
  RUNNER_REQUIRED: 'This runner can no longer take orders. Choose another trip.',
  SELF_ACCEPT: 'You cannot add your own order to your own trip.',
  TRIP_ROUTE: 'The pickup, destination or order type does not match this trip. Edit your order.',
  TRIP_ORDER_CHANGED: 'The selected order has changed. Refresh and try again.',
  TRIP_ARRIVAL: 'Your food arrives after this runner leaves.',
  TRIP_FULL: 'This trip is full. Go back and edit your order.',
  TOO_MANY_ACTIVE: 'This runner already has the maximum number of active orders.',
  TRIP_NOT_FOUND: 'Trip not found.',
  TRIP_OFFER_GONE: 'This request is no longer available. Refresh the trip.',
  TRIP_INPUT: 'Check the trip route, capacity and selected orders.',
  TRIP_TIME: 'Choose a valid departure time.',
  TRIP_HAS_ORDERS: 'This trip still has orders. Finish them first.',
  TRIP_PICKUP_REQUIRED: 'Pick up every order on this trip before delivering.',
  FORBIDDEN: 'You do not have permission to do this.',
  NOT_COMPLETED: 'The order is not delivered yet, so it cannot be confirmed.',
  COMPLAINT_OPEN: 'A report on this order is being handled. Resolve it first.',
  UNAUTHORIZED: 'Your sign-in has expired. Please sign in again.',
  NETWORK: 'Network error. Check your connection and try again.',
  BAD_COUPON_ID: 'Choose a valid coupon.',
  COUPON_NOT_FOUND: 'This coupon could not be found.',
  COUPON_EXPIRED: 'This coupon has expired.',
  COUPON_USED: 'This coupon has already been used.',
  COUPON_RESERVED: 'This coupon is already reserved by another order.',
  COUPON_TYPE_MISMATCH: 'This coupon does not apply to this order type.',
  COUPON_MIN_SPEND: 'This order does not meet the coupon minimum.',
  COUPON_NO_TIP: 'Coupons cannot be combined with an extra tip.',
  COUPON_NO_DISCOUNT: 'This coupon cannot be applied to the current amount.',
  COUPON_PAYMENT_REQUIRED: 'Coupons require online payment.',
  ALREADY_JOINED: 'You already took this survey. Each student can answer once.',
  CAMPUS_MISMATCH: 'This order belongs to another campus and cannot be accepted here.',
  ORDER_TAKEN: 'Someone else just took this order.',
  ALREADY_TAKEN: 'Someone else just took this order.',
  NOT_PENDING: 'Someone else just took this order.',
  PICKUP_CODE_REQUIRED: 'Enter a valid pickup code or upload a pickup screenshot.',
  RUNNER_INFO_REQUIRED: 'Add at least a photo or a note in For your runner.',
  BAD_TITLE: 'Task details must be between 5 and 4000 characters.',
  BAD_DEADLINE: 'Choose a future deadline.',
  ORDER_NOT_EDITABLE: 'This order can no longer be edited.',
};
function localizeError(e) {
  if (!e || !isEn()) return e;
  const en = ERROR_EN[e.code];
  if (!en) return e;
  const out = e instanceof Error ? e : Object.assign(Error(en), e);
  out.message = en;
  return out;
}
function tripNum(v) {
  const n = Number(String(v == null ? '' : v).replace(/^xp-trip-/, ''));
  return Number.isSafeInteger(n) && n > 0 ? n : 0;
}

function addressLine(data) {
  return String(data.deliveryAddress || [data.dorm, data.room].filter(Boolean).join(' ') || data.room || '').trim();
}
function titleOf(data) {
  // 2026-12-06: task details go up to the server's own limit (BAD_TITLE: 5–4000 characters, same as editTask and the
  // post form's maxlength); the old 40-character cut lost everything after "Laundry: bag at Building 2 Room 305, bri"
  if (data.title) return String(data.title).slice(0, data.category === 'task' ? 4000 : 40);
  if (data.category === 'parcel') return data.parcelReturn ? '快递退件' : '快递代取';
  if (data.night) return '夜市代买';
  return '外卖代取';
}
function bodyOf(data) {
  const orderCampus = tc.normalizeCampusId(data.campusId || data.campus || tc.currentCampus(), 'sip');
  const body = {
    campus: orderCampus,
    type: data.night ? 'night' : (TYPE[data.category] || 'other'),
    title: titleOf(data),
    // 2026-12-13: the parcel page keeps "Note for the runner" in description; only note was sent, so the runner never got it
    description: String((data.category === 'parcel' && data.description) || data.note || '').slice(0, 200),
    pickup_location: String(data.pickupPoint || data.station || ''),
    delivery_location: addressLine(data),
    destination_type: data.destinationType === 'place' ? 'place' : 'dorm',
    recipient_phone: String(data.phone || ''),
    // 服务端白名单是中文名（文缘/文星/文萃/文荟/芭菲），客户端传的是 id（wenyuan…）
    area: (() => { const c = require('./campus'), raw = String(data.area || '').trim();
      if (!raw) { const ar = c.areaOfBuilding(data.dorm); return ar ? ar.zh : ''; }
      const list = c.AREAS || [];
      const hit = list.find(a => a.id === raw) || list.find(a => a.zh === raw);
      return hit ? hit.zh : raw; })(),
    floor: data.destinationType === 'place' ? 0 : (require('./campus').floorOfRoom(data.room) || Number(data.floor) || 0),
    shop: String(data.shop || ''),
    dorm_type: ['male', 'female'].includes(data.dormGender) ? data.dormGender : '',
    pickup_code: (data.codes || [])[0] || '',
    // 2026-11-26: photos travel with the order (the pickup screenshot first) so the runner can see them;
    // they were never sent before. The app reads them back from order.images.
    // 2026-11-29: the takeaway placement photo (riderPhoto) was dropped here, so the runner never got it.
    images: [data.noticePhoto].concat(Array.isArray(data.riderPhotos) ? data.riderPhotos : [data.riderPhoto], Array.isArray(data.orderPictures) ? data.orderPictures : [])
      .map((x) => (x && typeof x === 'object' ? (x.url || x.fileID || '') : String(x || ''))).filter(Boolean).slice(0, 6)
  };
  // 加入顺路行程：服务端只认数字 trip_id，客户端是 'xp-trip-12' 这种
  // 只认字符串/数字：页面曾把布尔标记 joinedTrip=true 当成 tripId 传进来，导致 trip_id 丢失
  if (typeof data.tripId === 'string' || typeof data.tripId === 'number') {
    const n = tripNum(data.tripId);
    if (n) body.trip_id = n;
  }
  // 优惠券：把页面选中的 user_coupon_id 传给服务端，由服务端核销并按折后实付发起微信支付
  const rawCoupon = data.user_coupon_id != null ? data.user_coupon_id : data.couponId;
  const couponNum = Number(String(rawCoupon == null ? '' : rawCoupon).trim());
  if (Number.isSafeInteger(couponNum) && couponNum > 0) {
    body.user_coupon_id = couponNum;
  }
  if (data.category === 'parcel') {
    const toServerSize = (k) => (k === 'oversized' ? 'xlarge' : String(k || ''));
    // A return keeps the same fields (pickup_location = station, delivery_location = dorm); only the direction flips.
    if (data.parcelReturn) body.parcel_direction = 'return';
    if (data.parcelSize) body.size = toServerSize(data.parcelSize);
    if (Array.isArray(data.parcelItems)) {
      body.size_items = data.parcelItems.reduce((acc, it) => {
        const k = toServerSize(it.size);
        if (k) acc[k] = (acc[k] || 0) + 1;
        return acc;
      }, {});
      body.pickup_code = data.parcelItems.map(it => it.code).filter(Boolean).join(',');
    }
    // 2026-12-19: needed-by time, fragile, ground-floor lobby and "Need it faster?" now reach the server (docs/parcel-server.md)
    const by = /^\d{4}-\d{2}-\d{2}$/.test(String(data.deliveryDate || '')) && /^\d{1,2}:\d{2}$/.test(String(data.deadline || ''))
      ? Date.parse(data.deliveryDate + 'T' + String(data.deadline).padStart(5, '0') + ':00+08:00') : 0;
    if (Number.isSafeInteger(by) && by > Date.now()) body.deliver_by = by;
    if (data.fragile) body.fragile = true;
    if (data.lobbyPickupAllowed) body.lobby_ok = true;
    const tipCents = Math.round(Number(data.tip || 0) * 100);
    if (require('./feature-flags').extraOffer && tipCents > 0 && !body.user_coupon_id) body.tip_cents = tipCents;
  }
  if (data.category === 'takeout') {
    const unit = Math.round(Number(data.price) * 100);
    const minCents = data.night ? 400 : tc.minPriceCents(orderCampus);
    if (Number.isSafeInteger(unit) && unit >= minCents) {
      body.unit_reward_cents = unit;
      body.bag_count = data.night ? 1 : Math.min(5, Math.max(1, Math.floor(Number(data.bags) || 1)));
    }
    if (data.night && Number(data.nightShopId) > 0 && Array.isArray(data.nightItems) && data.nightItems.length) {
      body.night_shop_id = Number(data.nightShopId);
      body.night_items = data.nightItems;
      if (data.shop) body.title = ('夜市代买 · ' + String(data.shop)).slice(0, 40);
    }
    if (!data.night) {
      body.arrived = !!data.arrived;
      if (!data.arrived && data.arrivalTime) {
        let at = 0;
        try { at = require('./workflow').todayAt(data.arrivalTime); } catch (_) {}
        if (at) { body.food_arrival_at = at; body.arrival_at = at; }
      }
    }
  }
  if (data.category === 'task') {
    const cents = Math.round(Number(data.price) * 100);
    const target = require('./survey').poolOn() ? Math.floor(Number(data.targetCount) || 0) : 0;
    if (Number.isSafeInteger(cents) && cents >= tc.minPriceCents(orderCampus)) {
      body.unit_reward_cents = cents;
      body.price_cents = cents;
    }
    // 2026-12-09 (user): Car pool · Go together is free: ¥0 and no payment. Sent only when feature-flags carpoolFree is on,
    // after the server accepts it (docs/carpool-server.md).
    if (data.free === true) { body.price_cents = 0; body.unit_reward_cents = 0; body.free = true; }
    body.task_mode = data.taskMode === 'online' ? 'online' : 'offline';
    const due = Number(data.dueAt);
    if (Number.isSafeInteger(due) && due > 0) body.task_due_at = due;
    // 2026-12-14 (user): a Survey for many people; price_cents is the whole budget (docs/survey-server.md)
    if (target > 1) { body.target_count = target; body.share_cents = Math.round(cents / target); }
  }
  return body;
}
function parseTs(v) {
  if (!v) return 0;
  if (typeof v === 'number' && Number.isFinite(v)) return v > 1e11 ? v : v * 1000;
  const s = String(v).trim();
  if (/^\d+$/.test(s)) { const n = Number(s); return n > 1e11 ? n : n * 1000; }
  const iso = s.includes('T') ? s : s.replace(' ', 'T');
  // 服务端时间统一是「北京时间」的 'YYYY-MM-DD HH:MM:SS'，不带时区。
  // 之前补 'Z' 当 UTC 解析，页面上的下单/送达时间整体多了 8 小时。
  const norm = /Z|[+-]\d{2}:?\d{2}$/.test(iso) ? iso : iso + '+08:00';
  const t = Date.parse(norm);
  return Number.isFinite(t) ? t : (Date.parse(s) || 0);
}
function parseUtcTs(v) {
  if (!v) return 0;
  if (typeof v === 'number' && Number.isFinite(v)) return v > 1e11 ? v : v * 1000;
  const s = String(v).trim();
  if (!s) return 0;
  if (/^\d+$/.test(s)) { const n = Number(s); return n > 1e11 ? n : n * 1000; }
  const iso = s.includes('T') ? s : s.replace(' ', 'T');
  const norm = /Z|[+-]\d{2}:?\d{2}$/.test(iso) ? iso : iso + 'Z';
  const t = Date.parse(norm);
  return Number.isFinite(t) ? t : 0;
}
function myAccountId() {
  const u = require('./util').getUser() || {};
  const p = (store.get() || {}).profile || {};
  return String(u.id || u.accountId || p.accountId || '');
}
function fullAvatar(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (/^(https?:|wxfile:|data:|cloud:|\/assets\/)/.test(s)) return s;
  return require('./config').baseUrl + (s.startsWith('/') ? s : '/' + s);
}
function fullMediaList(raw) {
  let list = raw;
  if (typeof list === 'string') {
    const trimmed = list.trim();
    if (trimmed.startsWith('[')) { try { list = JSON.parse(trimmed); } catch (_) { list = [trimmed]; } }
    else list = trimmed ? [trimmed] : [];
  }
  if (!Array.isArray(list)) list = list ? [list] : [];
  return [...new Set(list
    .map((x) => (x && typeof x === 'object' ? (x.url || x.fileID || '') : x))
    .map(fullAvatar)
    .filter(Boolean))];
}
function toRequest(order, opts = {}) {
  const cent = n => Math.round(Number(n || 0));
  const statusMap = {
    pending: 'waiting', accepted: 'taken', picked_up: 'collected',
    // 服务端只有 completed（跑手已送达）；正式版一直把它当「已完成」展示，
    // 这里保持一致，避免体验版一堆历史单挂在「进行中·待确认」。
    completed: 'confirmed', confirmed: 'confirmed', cancelled: 'cancelled',
    refunded: 'refunded', disputed: 'disputed'
  };
  // completed 有两种含义：等发布人确认（await_confirm / offline_unconfirmed），
  // 以及早已确认过的历史单。前者留在「待确认」，后者算已完成。
  const awaiting = order.status === 'completed' && (order.await_confirm || order.offline_unconfirmed);
  const status = order.status === 'completed'
    ? (awaiting ? 'delivered' : 'confirmed')
    : (order.status === 'cancelled' && order.payment_status === 'refunded' ? 'refunded' : (statusMap[order.status] || 'waiting'));
  const category = order.type === 'express' ? 'parcel' : (order.type === 'other' ? 'task' : 'takeout');
  const myId = myAccountId();
  const pubId = order.publisher_id != null ? String(order.publisher_id) : (order.user_id != null ? String(order.user_id) : '');
  // 服务端把接单人选在 acceptor 对象里（runner_id 是老字段）
  const runRaw = order.runner_id != null ? order.runner_id
    : (order.acceptor_id != null ? order.acceptor_id : (order.acceptor && order.acceptor.id));
  const runId = runRaw != null ? String(runRaw) : '';
  const isRunner = order.is_runner !== undefined ? !!order.is_runner : (!!myId && !!runId && runId === myId);
  const isMine = order.is_mine !== undefined
    ? !!order.is_mine
    : (pubId ? (!!myId && pubId === myId) : (!!opts.defaultMine && !isRunner));
  const id = 'xp-' + order.id;
  const codes = order.pickup_code
    ? String(order.pickup_code).split(',').map(s => s.trim()).filter(Boolean)
    : (category === 'takeout' ? [''] : []);
  const fromServerSize = (k) => (k === 'xlarge' ? 'oversized' : String(k || ''));
  const rawSizeItems = order.size_items && typeof order.size_items === 'object' ? order.size_items : null;
  const sizeItems = rawSizeItems ? Object.keys(rawSizeItems).reduce((acc, k) => {
    const ck = fromServerSize(k);
    if (ck) acc[ck] = (acc[ck] || 0) + (Number(rawSizeItems[k]) || 0);
    return acc;
  }, {}) : null;
  const orderSize = fromServerSize(order.size);
  const big = sizeItems
    ? (Number(sizeItems.large || 0) + Number(sizeItems.oversized || 0))
    : (['large', 'oversized'].includes(orderSize) ? 1 : 0);
  // 2026-11-27: count parcels from size_items when the server sends them. The hall hides pickup codes from other
  // runners, so counting codes showed "1 box" for a 6-parcel order.
  const sizedTotal = sizeItems ? Object.values(sizeItems).reduce((n, v) => n + (Number(v) || 0), 0) : 0;
  const orderKeys = ['small', 'medium', 'large', 'oversized'];
  const parcelItems = category === 'parcel' ? (() => {
    const out = [];
    if (sizeItems && sizedTotal > 0) {
      let idx = 0;
      for (const k of orderKeys) {
        const cnt = Math.max(0, Math.floor(Number(sizeItems[k]) || 0));
        for (let i = 0; i < cnt; i++) out.push({ size: k, code: codes[idx++] || '', pickupPoint: STATION_FROM_ZH[order.pickup_location] || order.pickup_location || '' });
      }
    } else if (orderSize) {
      const sz = orderKeys.includes(orderSize) ? orderSize : 'small';
      const cnt = Math.max(1, codes.length);
      for (let i = 0; i < cnt; i++) out.push({ size: sz, code: codes[i] || '', pickupPoint: STATION_FROM_ZH[order.pickup_location] || order.pickup_location || '' });
    }
    return out;
  })() : undefined;
  const small = category === 'parcel'
    ? Math.max(0, Math.max(1, sizedTotal || codes.length) - big)
    : (category === 'takeout' ? Math.max(1, Number(order.bags || 1)) : 1);
  const collected = ['collected', 'delivered', 'confirmed'].includes(status) ? codes.slice() : [];
  const createdAt = parseTs(order.created_at) || Date.now();
  const riderPhotos = fullMediaList(Array.isArray(order.rider_photos) ? order.rider_photos : (order.rider_photo ? [order.rider_photo] : []));
  const rawOrderImages = Array.isArray(order.images) && order.images.length
    ? order.images
    : (order.images != null && !Array.isArray(order.images) ? order.images : order.order_pictures);
  const orderPictures = fullMediaList(rawOrderImages);
  // 2026-11-27: trip_id is only the trip the customer ASKED to join. While the order is still waiting it is a join
  // request, not part of that trip — using it here hid the request from the runner's "New requests" (Accept/Decline).
  const realTrip = order.runner_trip_id || (status !== 'waiting' ? order.trip_id : null);
  const runnerId = realTrip
    ? ('xp-trip-' + realTrip)
    : (runId && ['taken', 'collected', 'delivered', 'confirmed', 'disputed'].includes(status) ? ('xp-trip-' + order.id) : null);
  const where = splitDorm(order.delivery_location);
  const publicLocation = splitDorm(order.public_delivery_location);
  const explicitRoom = String(order.room || order.dorm_room || '').trim();
  const station = STATION_FROM_ZH[order.pickup_location] || order.pickup_location || '';
  const hasDormFields = !where.place || !publicLocation.place || !!order.dorm || !!explicitRoom || /^Dorm\b/i.test(String(order.delivery_location || ''));
  const destinationType = order.destination_type || (hasDormFields || /^接单后可见$/.test(String(order.delivery_location || '').trim()) ? 'dorm' : 'place');
  const dorm = (where.place ? '' : where.dorm) || (!publicLocation.place ? publicLocation.dorm : '') || order.dorm || (destinationType === 'place' ? '' : where.address || '');
  const room = where.place ? (!publicLocation.place ? (publicLocation.room || explicitRoom) : explicitRoom) : (where.room || publicLocation.room || explicitRoom);
  const area = (where.place ? (!publicLocation.place ? AREA_ID[publicLocation.area] : '') : AREA_ID[where.area]) || order.area || '';
  const floor = Number(order.floor || order.delivery_floor) || where.floor || publicLocation.floor || 0;
  const publicRoom = publicLocation.room || '';
  const deliveryAddress = destinationType === 'place' ? (where.place ? where.address : String(order.delivery_location || '')) : String(order.delivery_location || '');
  // 2026-12-14: a Survey for many people: runners see what one person gets, the student sees the whole budget
  const pool = category === 'task' ? require('./survey').poolOf(order) : null;
  const placeName = destinationType === 'place' ? String(order.place_name || (deliveryAddress && !/^接单后可见$/.test(deliveryAddress) ? deliveryAddress : '') || '') : '';
  return {
    unread: Number((order && (order.unread_chat || order.unread)) || 0),
    id, xpId: order.id,
    category,
    night: order.type === 'night',
    ...(category === 'parcel' && order.parcel_direction === 'return' ? { parcelReturn: true } : {}),
    title: order.title || '',
    // 2026-12-06: kind of task for its icon; guessed from the title until the server stores it (utils/trash-run.js)
    service: order.service || (category === 'task' && require('./trash-run').isTrash(order.title) ? 'trash' : category === 'task' && require('./gym-coupon').isGym(order.title) ? 'gym' : category === 'task' && require('./laundry').isLaundry(order.title) ? 'laundry' : category === 'task' && require('./buy-for-me').isBuy(order.title) ? 'buy' : category === 'task' && require('./feature-flags').tcSurveyForm && require('./survey').isSurvey(order.title) ? 'survey' : ''),
    note: order.description || order.note || '',
    shop: order.shop || '',
    nightShopId: Number(order.night_shop_id) || 0,
    foodCents: Number(order.food_cents) || 0,
    packingFeeCents: Number(order.packing_fee_cents) || 0,
    advanceCents: Number(order.advance_cents) || 0,
    nightOrder: order.night_order && typeof order.night_order === 'object' ? order.night_order : null,
    receiptPhotos: fullMediaList(Array.isArray(order.receipt_photos) ? order.receipt_photos : []),
    purchaseStatus: (Number(order.advance_cents) > 0 || (order.night_order && order.night_order.shop_id)) ? 'needs_purchase' : (order.purchase_status || ''),
    station,
    pickupPoint: station,
    dorm,
    room,
    publicRoom,
    deliveryAddress,
    ...(placeName ? { placeName } : {}),
    destinationType,
    area,
    floor,
    phone: order.recipient_phone || '',
    ...(pool ? { pool } : {}),
    ...(order.parent_order_id ? { parentId: 'xp-' + order.parent_order_id } : {}),
    reward: pool && !isMine ? pool.shareCents / 100 : cent(
      order.price && order.price.total_cents !== undefined ? order.price.total_cents
      : order.price_cents !== undefined ? order.price_cents
      : order.reward !== undefined ? order.reward
      : (order.reward_cents || 0)) / 100,
    discount: (() => {
      const dc = cent(order.coupon_discount_cents || (order.price && order.price.coupon_discount_cents) || 0);
      return dc > 0 ? (dc / 100).toFixed(2) : '';
    })(),
    couponTitle: order.coupon_name || '',
    status,
    disputed: status === 'disputed' || !!order.disputed,
    campusId: tc.normalizeCampusId(order.campus || order.campusId, 'sip'),
    ...(category === 'task' ? {
      taskMode: (order.task_mode || order.taskMode) === 'online' ? 'online' : 'offline',
      ...(parseTs(order.task_due_at || order.due_at || order.dueAt) ? { dueAt: parseTs(order.task_due_at || order.due_at || order.dueAt) } : {}),
    } : {}),
    ...((status === 'cancelled' || status === 'refunded') ? {
      refundAmount: (() => {
        if (order.payment_status === 'unpaid') return '0.00';
        if (pool) return (pool.refundCents / 100).toFixed(2);   // only the places nobody took
        const baseCents = cent(
          order.price && order.price.total_cents !== undefined ? order.price.total_cents
          : order.price_cents !== undefined ? order.price_cents
          : order.reward !== undefined ? order.reward
          : (order.reward_cents || 0)
        );
        const svcCents = cent(order.service_fee_cents || 0);
        const discCents = cent(order.coupon_discount_cents || (order.price && order.price.coupon_discount_cents) || 0);
        const paidCents = order.pay_amount_cents !== undefined ? cent(order.pay_amount_cents) : Math.max(0, baseCents + svcCents - discCents);
        return (paidCents / 100).toFixed(2);
      })(),
    } : {}),
    dormGender: order.dorm_type || '',
    ids: Array.isArray(order.ids) && order.ids.length ? order.ids : [id],
    codes,
    small,
    big,
    ...(category === 'parcel' && orderKeys.includes(orderSize) ? { parcelSize: orderSize } : {}),
    ...(category === 'parcel' ? {
      // 2026-12-19: the server now keeps the needed-by time, fragile and the ground-floor lobby choice (docs/parcel-server.md)
      ...(Number(order.deliver_by) > 0 ? { deadline: require('./china-time').time(Number(order.deliver_by)), deliverByAt: Number(order.deliver_by) } : {}),
      ...(order.fragile ? { fragile: true } : {}),
      ...(order.lobby_ok ? { lobbyPickupAllowed: true } : {}),
    } : {}),
    // offers added while waiting (raise_cents) and tips after acceptance (tip_cents), in yuan
    raised: (Number(order.raise_cents) || 0) / 100,
    ...(category === 'task' && Number(order.tip_cents) > 0 ? { taskTip: Number(order.tip_cents) / 100 } : {}),
    ...(order.free ? { free: true } : {}),
    ...(Number(order.auto_confirm_at_ms) > 0 ? { autoConfirmAt: Number(order.auto_confirm_at_ms) } : {}),
    ...(Number(order.buy_refund_cents) > 0 ? { buyRefund: Number(order.buy_refund_cents) / 100, buyRefundStatus: order.buy_refund_status || '' } : {}),
    ...(parcelItems && parcelItems.length ? { parcelItems } : {}),
    collected,
    arrived: order.arrived !== undefined
      ? !!order.arrived
      : (category === 'takeout' && !order.night && (!(order.food_arrival_at || order.arrival_at) || parseTs(order.food_arrival_at || order.arrival_at) <= Date.now())),
    ...(Number(order.seal_reported_at) > 0 ? { sealReportedAt: Number(order.seal_reported_at) } : {}),
    photo: fullAvatar(order.delivery_photo || order.photo || ''),
    // 2026-12-10: Buy for me sends two finishing photos, [receipt, at the door] (docs/buy-for-me-server.md)
    deliveryPhotos: fullMediaList(Array.isArray(order.delivery_photos) ? order.delivery_photos : []),
    // 2026-12-08: the runner's finishing note (the server keeps it as completion_note); Buy for me puts the receipt total in it
    completionNote: String(order.completion_note || order.delivery_note || order.completionNote || ''),
    riderPhoto: riderPhotos[0] || '',
    riderPhotos,
    orderPictures,
    paymentStatus: order.payment_status || '',
    cancel_reason: order.cancel_reason || '',
    cancelReason: order.cancel_reason || '',
    closesAt: (Number(order.expires_at_ms) || parseUtcTs(order.expires_at) || parseTs(order.closes_at) || 0)
      || (category === 'takeout' ? (createdAt + 3600000) : 0),
    arrivalAt: parseTs(order.food_arrival_at || order.arrival_at) || createdAt,
    createdAt,
    takenAt: parseTs(order.accepted_at || order.taken_at),
    collectedAt: parseTs(order.picked_up_at || order.collected_at),
    deliveredAt: parseTs(order.completed_at || order.delivered_at),
    confirmedAt: parseTs(order.confirmed_at),
    cancelledAt: status === 'cancelled' ? (parseTs(order.cancelled_at || order.updated_at) || createdAt) : 0,
    refundedAt: status === 'refunded' ? (parseTs(order.refunded_at || order.updated_at) || createdAt) : 0,
    ownerId: pubId || (isMine ? myId : ''),
    runnerUserId: runId,
    runnerId,
    isMine,
    mine: isMine,
    isRunner,
    ownerAvatar: fullAvatar(
      (order.publisher && (order.publisher.avatar || order.publisher.avatar_url || order.publisher.avatarUrl))
      || order.publisher_avatar || order.publisher_avatar_url || order.avatar_url || order.avatar || ''
    ),
    owner: nick(
      (order.publisher && (order.publisher.nickname || order.publisher.name))
      || order.publisher_name || order.nickname || ''
    ),
    runnerName: nick(order.runner_name || (order.acceptor && order.acceptor.nickname) || ''),
    runnerPhone: order.runner_phone || '',
    runnerStats: {
      jobsDone: Number(
        order.runner_jobs
        ?? (order.acceptor && order.acceptor.accept_level && order.acceptor.accept_level.count)
        ?? (order.runnerStats && order.runnerStats.jobsDone)
      ) || 0,
    },
    history: Array.isArray(order.history) ? order.history : [],
    ...(order.offered_trip_id && order.status === 'pending' ? {
      offeredTripId: 'xp-trip-' + order.offered_trip_id,
      offerExpiresAt: parseTs(order.offer_expires_at),
    } : {})
  };
}
async function create(data) {
  const payload = bodyOf(data);
  if (!payload.create_request_key) {
    payload.create_request_key = String(data.createRequestKey || data.operationId || ('ord-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10))).slice(0, 96);
  }
  console.log('[order] create trip_id=', payload.trip_id || 0, 'type=', payload.type);
  const res = await api.post('/api/orders', payload);
  if (!res || res.ok !== true) throw Error((res && res.message) || say('发布失败', 'Could not post the order'));
  let order = res.order || res;
  const request = toRequest(order, { defaultMine: true });
  store.update(s => { s.requests = s.requests || []; if (!s.requests.some(r => r.id === request.id)) s.requests.unshift(request); });

  // 未支付的单不算发布成功：先拉起支付，取消就把这单撤掉，避免大厅里出现空单
  if (order && order.payment_status === 'unpaid') {
    try {
      const paid = await pay(numIdOf(request.id));   // 服务端要数字 id，'xp-123' 会被判订单不存在
      if (paid && paid.paid) {
        // 主动查单：微信回调可能晚到，查单会让服务端立即记为已付，加入行程的请求才会发给跑手
        await api.get('/api/pay/status/' + numIdOf(request.id)).catch(() => null);
        const fresh = await api.get('/api/orders/' + numIdOf(request.id)).catch(() => null);
        if (fresh && (fresh.order || fresh)) order = fresh.order || fresh;
      }
    } catch (e) {
      await api.post('/api/orders/' + numIdOf(request.id) + '/cancel',
        { cancel_reason: '其他：未完成支付' }).catch(() => {});
      store.update((s) => { s.requests = (s.requests || []).filter((r) => numIdOf(r.id) !== numIdOf(request.id)); });
      if (payload.user_coupon_id) require('./xp-rewards').load().catch(() => []);
      const unpaid = say('支付未完成，订单未发布', 'Payment was not completed, so the order was not posted');
      const err = Error(/cancel|取消/i.test(String(e && e.message || '')) ? unpaid : (localizeError(e) && localizeError(e).message) || unpaid);
      err.code = 'PAY_CANCELLED';
      throw err;
    }
  }
  await mine().catch(() => []);
  if (payload.user_coupon_id) await require('./xp-rewards').load().catch(() => []);
  return { id: request.id, order, request };
}
function pay(orderId) {
  return api.post('/api/pay/prepay', { order_id: Number(orderId) }).then(res => {
    if (!res || res.ok !== true) throw Error((res && res.message) || say('支付发起失败', 'Could not start the payment'));
    const payParams = res.pay;
    if (!payParams) return { offline: true };
    return new Promise((resolve, reject) => {
      wx.requestPayment({ ...payParams, success: () => resolve({ paid: true }), fail: e => reject(Error(e && e.errMsg || say('支付取消', 'Payment cancelled'))) });
    });
  });
}
let completedBefore = 0;
let completedHasMore = false;
let completedPagedInSession = false;
let completedBackfillAt = 0;
let completedLoading = null;

async function hall() {
  // 大厅是公开接口（optionalAuth），游客也能看单；按当前所选校区严格隔离（sip / taicang）
  const cid = encodeURIComponent(tc.currentCampus());
  // 2026-12-07: online tasks (e.g. Gym coupon bookings) can be done from either campus, so the hall also lists the other
  // campus's open online tasks and rides between the campuses (utils/every-campus.js)
  const otherCid = tc.normalizeCampusId(tc.currentCampus(), 'sip') === 'taicang' ? 'sip' : 'taicang';  // 首屏只拉最新 1 页已完成单（200 条）+ 服务端精确 completed_total，避免每次轮询串行翻 6 页拖慢首屏
  const [openRes, doneRes, accRes, pickRes, otherRes] = await Promise.all([
    api.get('/api/orders?status=pending&campus=' + cid).catch(() => ({})),
    api.get('/api/orders?status=completed&limit=200').catch(() => ({})),
    api.get('/api/orders?status=accepted&limit=50&campus=' + cid).catch(() => ({})),
    api.get('/api/orders?status=picked_up&limit=50&campus=' + cid).catch(() => ({})),
    api.get('/api/orders?status=pending&campus=' + otherCid).catch(() => ({})),
  ]);
  const pick = (r) => (r && (r.list || r.orders)) || [];
  const freshDoneRaw = pick(doneRes);
  const freshDone = freshDoneRaw.map(o => ({...toRequest(o), status:'confirmed', done:true}));
  const freshDoneIds = new Set(freshDone.map(r => r.id));
  // 仅保留本会话已翻页加载的更早历史单，避免旧磁盘缓存残留造成断层
  const olderDone = completedPagedInSession
    ? (store.get().publicJobs || []).filter(r => r && r.status === 'confirmed' && !freshDoneIds.has(r.id))
    : [];
  const mergedDone = freshDone.concat(olderDone);
  if (!completedPagedInSession) {
    completedBefore = freshDoneRaw.length ? Number(freshDoneRaw[freshDoneRaw.length - 1].id) || 0 : 0;
    completedHasMore = !!(doneRes && doneRes.has_more);
  }
  const serverCompletedTotal = Number((doneRes && doneRes.total) || (openRes && openRes.completed_total) || 0);
  const rows = pick(openRes).map(o => toRequest(o))
    .concat(mergedDone)
    // 进行中·公开进度：服务端只给已接单/已取货的公开单
    .concat(pick(accRes).map(o => toRequest(o)))
    .concat(pick(pickRes).map(o => toRequest(o)));
  const seen = new Set(rows.map(r => r.id));
  for (const r of pick(otherRes).map(o => toRequest(o))) if (require('./every-campus')(r) && !seen.has(r.id)) { seen.add(r.id); rows.push(r); }
  store.update(s => {
    s.publicJobs = rows;
    if (serverCompletedTotal > 0) s.completedTotal = Math.max(serverCompletedTotal, mergedDone.length);
  });
  return rows;
}

async function loadMoreCompleted({ all = false } = {}) {
  if (!completedHasMore || !completedBefore) return false;
  if (all && Date.now() - completedBackfillAt < 5 * 60000) return false;
  if (completedLoading) return completedLoading;
  completedLoading = (async () => {
    const pages = all ? 10 : 1;
    let added = false;
    for (let i = 0; i < pages && completedHasMore && completedBefore; i++) {
      const r = await api.get('/api/orders?status=completed&limit=200&before=' + completedBefore).catch(() => ({}));
      const raw = (r && (r.list || r.orders)) || [];
      if (!raw.length) { completedHasMore = false; break; }
      const more = raw.map(o => ({...toRequest(o), status:'confirmed', done:true}));
      completedPagedInSession = true;
      completedBefore = Number(raw[raw.length - 1].id) || 0;
      completedHasMore = !!(r && r.has_more);
      const total = Number(r && r.total) || 0;
      store.update(s => {
        const prev = Array.isArray(s.publicJobs) ? s.publicJobs : [];
        const seen = new Set(prev.map(x => x && x.id));
        const extra = more.filter(x => !seen.has(x.id));
        if (extra.length) { s.publicJobs = prev.concat(extra); added = true; }
        if (total > 0) s.completedTotal = Math.max(total, (s.publicJobs || []).filter(x => x && x.status === 'confirmed').length);
      });
    }
    if (all && !completedHasMore) completedBackfillAt = Date.now();
    return added;
  })().finally(() => { completedLoading = null; });
  return completedLoading;
}
function syncTripsFromRequests(s, rows) {
  const existingTrips = Array.isArray(s.trips) ? s.trips : [];
  const runnerReqIds = new Set(rows.filter(r => r.isRunner).map(r => r.id));
  const byReq = new Map();
  for (const t of existingTrips) {
    for (const rid of (t.requestIds || [])) byReq.set(rid, t.id);
  }
  const tripMap = new Map();
  for (const t of existingTrips) {
    if (t.serverTrip) {
      tripMap.set(t.id, { ...t });
    } else {
      // 清理失效的本地占位行程（例如抢单失败残留的 0 单 / ¥0.00 空行程）
      const keptIds = (t.requestIds || []).filter(rid => runnerReqIds.has(rid));
      if (keptIds.length) tripMap.set(t.id, { ...t, requestIds: keptIds });
    }
  }
  for (const r of rows) {
    if (!r.isRunner) continue;
    const tid = byReq.get(r.id) || r.runnerId || ('xp-trip-' + (r.xpId || r.id));
    r.runnerId = tid;
    let t = tripMap.get(tid);
    if (!t) {
      t = {
        id: tid, campusId: r.campusId || 'sip', universityId: 'xjtlu',
        category: r.category || 'takeout', station: r.station || '', dorm: r.dorm || '',
        capacity: 1, depart: 'Now', phase: r.status === 'taken' ? 'collect' : (r.status === 'collected' ? 'deliver' : 'done'),
        requestIds: [r.id], cancelled: false, createdAt: r.takenAt || r.createdAt || Date.now()
      };
      tripMap.set(tid, t);
    } else if (!(t.requestIds || []).includes(r.id)) {
      t.requestIds = (t.requestIds || []).concat(r.id);
      t.capacity = Math.max(t.capacity || 1, t.requestIds.length);
    }
  }
  s.trips = [...tripMap.values()];
}
async function mine() {
  if (!require('./util').getToken()) return [];
  const res = await api.get('/api/orders/mine?campus=' + encodeURIComponent(tc.currentCampus()));
  // 服务端返回的是 { published, accepted }，不是 list；之前只读 list 导致
  // 「我发布的 / 我接的单」都空掉，只剩本地残留的一单。
  const published = (res && res.published) || [];
  const accepted = (res && res.accepted) || [];
  // 同一单可能既是我发布、又被我自己接下（顺路行程里自己加自己的单）。
  // 之前 accepted 会整行覆盖 published，isMine 变 false，导致「我发布的」里看不到。
  const merged = new Map();
  published.forEach((o) => { const r = toRequest(o, { defaultMine: true }); merged.set(r.id, r); });
  // 2026-11-27: an order in `accepted` is only mine to run when the server says I took it (is_runner, or the
  // runner id is my id). The poster saw their own order, taken by someone else, as "I accepted it" because
  // being in both lists was treated as proof. Only fall back to the list when the order names no runner.
  const me = myAccountId();
  const tookIt = (o, r) => {
    if (o.is_runner !== undefined) return !!o.is_runner;
    if (r.runnerUserId && me) return r.runnerUserId === me;
    return !(r.ownerId && me && r.ownerId === me);
  };
  accepted.forEach((o) => {
    const r = toRequest(o, { defaultMine: false });
    const existing = merged.get(r.id);
    const mineToRun = tookIt(o, r);
    if (existing) {
      if (mineToRun) { existing.isRunner = true; existing.runnerId = r.runnerId || existing.runnerId; }
      else { existing.isRunner = false; existing.runnerId = r.runnerId || existing.runnerId; existing.runnerUserId = r.runnerUserId || existing.runnerUserId; }
    } else if (mineToRun) { r.isRunner = true; r.mine = false; merged.set(r.id, r); }
    else { r.isRunner = false; r.isMine = r.mine = true; merged.set(r.id, r); }
  });
  const rows = [...merged.values()];
  store.update(s => {
    if (res && res.rider_photos_supported) {
      s.orderCapabilities = { ...(s.orderCapabilities || {}), riderPhotos: true, riderPhotosAppend: !!res.rider_photos_append_supported };
    }
    const existingTrips = Array.isArray(s.trips) ? s.trips : [];
    const byReq = new Map();
    for (const t of existingTrips) {
      for (const rid of (t.requestIds || [])) byReq.set(rid, t.id);
    }
    rows.forEach(r => { if (byReq.has(r.id)) r.runnerId = byReq.get(r.id); });
    // 服务端未开启原生 rider_photos 接口时，才回退使用本机缓存与聊天补图兜底
    if (!(s.orderCapabilities && s.orderCapabilities.riderPhotos)) {
      const kept = s.riderPhotoCache || {};
      rows.forEach(r => { if (r.isMine && !(r.riderPhotos || []).length && (kept[r.id] || []).length) { r.riderPhotos = fullMediaList(kept[r.id]); r.riderPhoto = r.riderPhotos[0] || ''; } });
      const placed = s.placementPhotos || {};
      rows.forEach(r => { if (r.isRunner && !(r.riderPhotos || []).length && (placed[r.id] || []).length) { r.riderPhotos = fullMediaList(placed[r.id]); r.riderPhoto = r.riderPhotos[0] || ''; } });
    }
    s.requests = rows;
    syncTripsFromRequests(s, rows);
  });
  flushRiderPhotos().catch(() => {});
  fetchPlacementPhotos().catch(() => {});
  return rows;
}
// 2026-11-29: the server has no "update order photos" route. Photos a poster adds after posting are kept on the
// phone (riderPhotoCache) and sent through the order chat once someone has accepted the order, tagged with
// PLACEMENT_TAG. Both phones hide tagged messages from the chat; the runner's phone shows them on the job card.
const RUNNING = ['taken', 'collected'];
const PLACEMENT_TAG = '[uniearn:placement-photo]';
const isPlacement = (m) => String((m && m.content) || '').trim() === PLACEMENT_TAG && !!(m && m.image);
function keepPlacementPhotos(reqId, messages) {
  const photos = [...new Set((messages || []).filter(isPlacement).map((m) => fullAvatar(m.image)).filter(Boolean))];
  if (!photos.length) return;
  store.update((s) => {
    s.placementPhotos = { ...(s.placementPhotos || {}), [reqId]: photos.slice(-3) };
    (s.requests || []).forEach((r) => { if (r.id === reqId && r.isRunner) { r.riderPhotos = photos.slice(-3); r.riderPhoto = r.riderPhotos[0]; } });
  });
}
// The runner's phone looks in the chat only for active takeaway jobs with unread messages (a new photo is unread).
async function fetchPlacementPhotos() {
  const s = store.get() || {};
  const due = (s.requests || []).filter((r) => r.isRunner && (r.category === 'takeout' || r.service === 'laundry') && RUNNING.includes(r.status) && Number(r.unread) > 0);
  for (const r of due) {
    const res = await api.get('/api/messages/order/' + numIdOf(r.id)).catch(() => null);
    const list = (res && (res.messages || res.list)) || [];
    const before = ((store.get() || {}).placementPhotos || {})[r.id] || [];
    const fresh = list.filter((m) => isPlacement(m) && !before.includes(fullAvatar(m.image))).length;
    keepPlacementPhotos(r.id, list);
    // the photo messages don't count as unread chat; keep the badge for real messages
    store.update((st) => { (st.requests || []).forEach((x) => { if (x.id === r.id) x.unread = Math.max(0, (Number(x.unread) || 0) - fresh); }); });
  }
}
async function flushRiderPhotos(onlyId) {
  const s = store.get() || {};
  const pending = s.pendingRiderPhotos || {};
  for (const reqId of Object.keys(pending)) {
    if (onlyId && reqId !== onlyId) continue;
    const row = (s.requests || []).find(r => r.id === reqId);
    if (!row || !RUNNING.includes(row.status)) {
      if (row && !['waiting', 'taken', 'collected'].includes(row.status)) store.update(st => { delete (st.pendingRiderPhotos || {})[reqId]; });
      continue;
    }
    const photos = (pending[reqId] || []).slice();
    for (const photo of photos) {
      await api.post('/api/messages/order/' + numIdOf(reqId), { content: PLACEMENT_TAG, image: photo });
      store.update(st => { const p = st.pendingRiderPhotos || {}; p[reqId] = (p[reqId] || []).filter(x => x !== photo); if (!p[reqId].length) delete p[reqId]; st.pendingRiderPhotos = p; });
    }
  }
}
// 聊天对象＝订单里的另一方。runnerId 可能是 'xp-trip-12' 这类本地 id，
// 传给 /api/messages/peer 前必须还原成数字用户 ID。
function peerOf(row) {
  if (!row) return 0;
  const raw = row.isRunner ? row.ownerId : (row.runnerUserId || row.runnerId);
  const n = Number(String(raw == null ? '' : raw).replace(/[^0-9]/g, ''));
  return Number.isSafeInteger(n) && n > 0 ? n : 0;
}

// 没有本地行时回退到订单详情，用 publisher_id / acceptor_id 算出对方
async function resolvePeer(reqId, row) {
  let peer = peerOf(row);
  if (peer) return peer;
  const me = Number((require('./util').getUser() || {}).id) || 0;
  const data = await api.get('/api/orders/' + numIdOf(reqId)).catch(() => null);
  const o = (data && (data.order || data)) || {};
  const acc = Number(o.acceptor_id != null ? o.acceptor_id : (o.acceptor && o.acceptor.id)) || 0;
  const pub = Number(o.publisher_id != null ? o.publisher_id : (o.publisher && o.publisher.id)) || 0;
  if (acc && acc !== me) return acc;
  if (pub && pub !== me) return pub;
  // 订单 id 可能来自行程（不是订单号）或已查不到：退回会话列表，
  // 用订单号匹配，退不到就取唯一那条会话。
  const conv = await api.get('/api/messages/conversations').catch(() => null);
  const list = (conv && (conv.list || conv.conversations)) || [];
  const target = numIdOf(reqId);
  const hit = list.find((c) => Array.isArray(c.orderIds) && c.orderIds.includes(target))
    || list.find((c) => c.latestOrder && c.latestOrder.id === target)
    || (list.length === 1 ? list[0] : null);
  return hit && hit.peerId ? Number(hit.peerId) : 0;
}

async function loadMessages(reqId, peerId, keepLocal) {
  if (!require('./util').getToken()) return [];
  // 2026-11-26: my messages go on the right. If the saved user is missing, fall back to my role in this order.
  const row = (store.get().requests || []).find(r => numIdOf(r.id) === numIdOf(reqId)) || {};
  const myId = Number((require('./util').getUser() || {}).id) || Number(row.isMine ? row.ownerId : row.isRunner ? row.runnerUserId : 0) || 0;
  // 聊天按订单隔离：先走 /api/messages/order/:id，只有拿不到订单号时才退回按人
  const orderId = numIdOf(reqId);
  let res = orderId ? await api.get('/api/messages/order/' + orderId).catch(() => null) : null;
  if (!res || !(res.messages || res.list)) {
    if (!peerId) return [];
    res = await api.get('/api/messages/peer/' + encodeURIComponent(String(peerId))).catch(() => ({}));
  }
  const rows = (res && (res.messages || res.list)) || [];
  // placement photos travel as tagged chat messages: they show on the order card, not as chat bubbles
  keepPlacementPhotos(reqId, rows);
  const out = rows.filter((m) => !isPlacement(m)).map((m) => ({
    id: m.id, text: m.content || '', photo: fullAvatar(m.image || ''),
    at: parseTs(m.created_at),
    mine: m.is_mine !== undefined ? !!m.is_mine : m.mine !== undefined ? !!m.mine : (!!myId && Number(m.sender_id) === myId),
  }));
  if (!out.length && keepLocal) return out;   // 服务端还没读到时别把刚发的气泡抹掉
  const target = numIdOf(reqId);
  store.update((s) => {
    (s.requests || []).forEach((r) => {
      if (numIdOf(r.id) !== target) return;
      r.messages = out;
      // 打开会话即视为已读：清掉红点计数
      r.unread = 0; r.supportUnread = 0;
    });
  });
  return out;
}

async function loadSupport() {
  if (!require('./util').getToken()) return [];
  const res = await api.get('/api/cs/messages').catch(() => ({}));
  const rows = (res && res.list) || [];
  const messages = rows.map((r) => ({
    id: r.id, text: r.content || '', photo: fullAvatar(r.image || ''),
    at: parseTs(r.created_at), mine: r.direction === 'user',
  }));
  store.update((s) => {
    const orderTickets = (s.supportTickets || []).filter((t) => !!t.orderId);
    s.supportTickets = [{ id: 'cs', orderId: null, messages }, ...orderTickets];
  });
  return messages;
}
async function loadOrderFeedback(orderId) {
  if (!require('./util').getToken()) return null;
  const numId = numIdOf(orderId);
  const res = await api.get('/api/reports/order-feedback' + (numId ? '?order_id=' + numId : ''));
  if (!res || res.ok === false) return null;
  const tickets = (res.tickets || []).map((t) => ({
    id: 'xp-rep-' + t.id,
    orderId: 'xp-' + t.order_id,
    status: t.status === 'open' ? 'open' : 'closed',
    reason: t.reason_key || '',
    createdAt: parseTs(t.created_at),
    messages: (t.messages || []).map((m, idx) => ({
      id: 'xp-rm-' + (m.id || idx),
      mine: m.direction === 'user',
      reason: idx === 0 && m.direction === 'user' ? (t.reason_key || '') : '',
      note: m.direction === 'user' ? (m.content || '') : undefined,
      text: m.content || '',
      photo: m.image ? fullAvatar(m.image) : '',
      at: parseTs(m.created_at) || parseTs(t.created_at) || Date.now(),
    })),
  }));
  const unreadByOrder = new Map((res.unread || []).map((u) => ['xp-' + u.order_id, u]));
  const activeList = res.active || [];
  store.update((s) => {
    const csTickets = (s.supportTickets || []).filter((t) => !t.orderId);
    const prevOrder = new Map((s.supportTickets || []).filter((t) => !!t.orderId).map((t) => [t.id, t]));
    const mergedOrder = tickets.map((t) => {
      const old = prevOrder.get(t.id);
      return (!t.messages.length && old && old.messages && old.messages.length) ? { ...t, messages: old.messages } : t;
    });
    s.supportTickets = csTickets.concat(mergedOrder);
    (s.requests || []).forEach((r) => {
      const u = unreadByOrder.get(r.id);
      r.supportUnread = u ? Number(u.count) || 0 : 0;
      r.supportPreview = u ? String(u.preview || '') : '';
      const act = activeList.filter((a) => ('xp-' + a.order_id) === r.id);
      r.feedbackOpen = act.length > 0;
      r.canResolveFeedback = act.some((a) => !!a.mine);
      r.feedbackResolutionCompletes = act.some((a) => !!a.mine && !!a.holds_settlement);
    });
  });
  return res;
}
async function syncLoyalty() {
  if (!require('./util').getToken()) return null;
  const state = store.get();
  const accountId = state.profile && state.profile.accountId;
  if (!accountId) return null;
  // 直接打 /api/loyalty/sync：xp-loyalty 在本地已有缓存的场景会走早退分支，
  // 不带回 yuni，鱼桶就会一直停在旧快照（角标永远是 1）。
  const data = await api.post('/api/loyalty/sync', {}).catch(() => null);
  if (!data) return null;
  store.update((s) => {
    if (data.progression) { s.progression = data.progression; s.progressionAccountId = accountId; }
    if (data.yuni) s.yuniPlay = data.yuni;
    if (data.rewards) s.rewards = require('./xp-rewards').mergeLoyaltyRewards(s.rewards, data.rewards);
  });
  return data;
}
function tripRow(t, now) {
  const joinUntil = parseTs(t.join_until);
  const requestIds = (t.request_ids || []).map((id) => 'xp-' + id);
  // 无人加入、开放时间已过的空行程：服务端仍是 collect，但实际已结束，不再挂在「我接的单」里
  const expiredEmpty = t.is_runner && t.phase === 'collect' && !requestIds.length && !(joinUntil > now);
  return {
    id: 'xp-trip-' + t.id, xpId: Number(t.id), serverTrip: true,
    campusId: tc.normalizeCampusId(t.campus || t.campusId, 'sip'), universityId: 'xjtlu',
    category: t.category, routeType: t.route_type || t.category,
    station: t.station || '', pickupAddress: t.pickup_address || '', waypoint: t.waypoint || '',
    destinationType: t.destination_type || 'dorm', dorm: t.dorm || '', dorms: t.dorms || [],
    deliveryAddress: t.delivery_address || '',
    capacity: Number(t.capacity) || 1, remaining: Number(t.remaining) || 0,
    departAt: parseTs(t.depart_at), joinUntil, depart: 'Now',
    phase: expiredEmpty ? 'ended' : t.phase, cancelled: expiredEmpty,
    runnerName: nick(t.runner_name || ''), runnerAvatar: fullAvatar(t.runner_avatar || ''),
    runnerJobs: Number(t.runner_jobs ?? t.runnerJobs) || 0,
    isRunner: !!t.is_runner, requestIds,
  };
}
// GET /api/trips：我的行程（含订单列表）、发给我的加入请求、可加入的公开行程
async function loadTrips(strict) {
  const want = tripNum((store.get() || {}).viewTripId);
  const url = tc.isTaicang()
    ? ('/api/trips?campus=taicang' + (want ? '&include=' + want : ''))
    : ('/api/trips' + (want ? '?include=' + want : ''));
  let data;
  try { data = await api.get(url); }
  catch (e) { if (strict) throw e; return null; }
  if (!data) return null;
  const now = Date.now();
  const signedIn = !!require('./util').getToken();
  // 2026-11-26: the trip I started belongs to me even when the server lists it only in public_trips
  // (marked is_runner). Count those as mine so the creator always sees it under My orders → I'm running,
  // and so it isn't marked as ended just because it is missing from `mine`.
  const mineRows = (data.mine || []).slice();
  (data.public_trips || []).forEach((t) => { if (t && t.is_runner && !mineRows.some((m) => String(m.id) === String(t.id))) mineRows.push(t); });
  const mineTrips = mineRows.map((t) => tripRow(t, now));
  const offers = signedIn ? (data.offers || []).map((o) => ({ ...toRequest(o), fromOffer: true })) : [];
  const seen = new Set();
  const publicTrips = (data.public_trips || []).filter((t) => (seen.has(t.id) ? false : (seen.add(t.id), true)))
    .map((t) => tripRow(t, now));
  store.update((s) => {
    const byId = new Map(mineTrips.map((t) => [t.id, t]));
    const claimed = new Set(mineTrips.flatMap((t) => t.requestIds));
    const runnerReqIds = new Set((s.requests || []).filter((r) => r.isRunner).map((r) => r.id));
    const kept = (s.trips || []).filter((t) => !byId.has(t.id)).map((t) => {
      // 服务端不再返回的真实行程已结束（mine 只排除 ended）
      if (signedIn && t.serverTrip && !t.cancelled) return { ...t, phase: 'ended', cancelled: true, joinUntil: 0 };
      // 同一单已归到服务端的真实行程，或已不在「我接的单」中（如抢单失败残留），就从本地行程移除
      const ids = (t.requestIds || []).filter((id) => !claimed.has(id) && (!signedIn || t.serverTrip || runnerReqIds.has(id)));
      return ids.length === (t.requestIds || []).length ? t : { ...t, requestIds: ids };
    }).filter((t) => t.serverTrip || (t.requestIds || []).length);
    const merged = (s.trips || []).filter((t) => byId.has(t.id)).map((t) => ({ ...t, ...byId.get(t.id) }));
    const fresh = mineTrips.filter((t) => !(s.trips || []).some((x) => x.id === t.id));
    if (signedIn) s.trips = merged.concat(fresh, kept);
    (s.requests || []).forEach((r) => { if (claimed.has(r.id)) r.runnerId = mineTrips.find((t) => t.requestIds.includes(r.id)).id; });
    const offerIds = new Set(offers.map((o) => o.id));
    s.requests = (s.requests || []).filter((r) => !(r.fromOffer && !offerIds.has(r.id)));
    for (const o of offers) {
      const i = s.requests.findIndex((r) => r.id === o.id);
      if (i < 0) s.requests.push(o);
      else if (s.requests[i].fromOffer) s.requests[i] = o;
      else Object.assign(s.requests[i], { offeredTripId: o.offeredTripId, offerExpiresAt: o.offerExpiresAt });
    }
    const pubIds = new Set(publicTrips.map((t) => t.id));
    s.openTrips = publicTrips;
    s.publicTrips = publicTrips;
    // 通过分享链接打开、但不是我的行程：放进 trips，加入页/下单页才能找到它
    if (want && pubIds.has('xp-trip-' + want) && !(s.trips || []).some((t) => t.id === 'xp-trip-' + want)) {
      s.trips = (s.trips || []).concat(publicTrips.filter((t) => t.id === 'xp-trip-' + want));
    }
  });
  return data;
}
async function sync() {
  const [h, m] = await Promise.all([hall(), mine(), loadSupport().catch(() => [])]);
  // 行程、反馈与积分同步互相独立，并行完成大幅缩短首屏同步耗时
  await Promise.all([
    loadTrips(),
    loadOrderFeedback(0).catch(() => null),
    syncLoyalty().catch(() => null),
  ]);
  return { hall: h, mine: m };
}
function numIdOf(v) { return Number(String(v || '').replace(/^xp-/, '')); }
function idOf(payload) { return numIdOf(payload && payload.id); }
function normalizeXpIds(payload) {
  if (Array.isArray(payload && payload.ids) && payload.ids.length) return payload.ids.map(String);
  if (Array.isArray(payload && payload.refs) && payload.refs.length) {
    return [...new Set(payload.refs.map(x => String((x && x.requestId) || '')).filter(Boolean))];
  }
  if (payload && payload.id) return [String(payload.id)];
  return [];
}
function acceptLocally(reqIds, results) {
  const firstOrder = results && results[0] && (results[0].order || results[0]);
  const tripId = 'xp-trip-' + (firstOrder && firstOrder.trip_id ? firstOrder.trip_id : numIdOf(reqIds[0]));
  let trip;
  store.update(s => {
    s.requests = s.requests || [];
    s.publicJobs = s.publicJobs || [];
    s.trips = s.trips || [];
    const matched = [];
    for (const reqId of reqIds) {
      let row = s.requests.find(r => r.id === reqId);
      const pub = s.publicJobs.find(r => r.id === reqId);
      if (!row && pub) { row = { ...pub }; s.requests.unshift(row); }
      if (row) {
        row.status = 'taken'; row.isRunner = true; row.runnerId = tripId; row.takenAt = Date.now();
        matched.push(row);
      }
      if (pub) { pub.status = 'taken'; pub.isRunner = true; pub.runnerId = tripId; pub.takenAt = Date.now(); }
    }
    const first = matched[0] || {};
    trip = {
      id: tripId, campusId: first.campusId || 'sip', universityId: 'xjtlu',
      category: first.category || 'takeout', station: first.station || '', dorm: first.dorm || '',
      capacity: Math.max(1, reqIds.length), depart: 'Now', phase: 'collect',
      requestIds: reqIds.slice(), cancelled: false, createdAt: Date.now()
    };
    s.trips = [trip, ...s.trips.filter(t => t.id !== tripId)];
  });
  return trip;
}
function updateRequestLocally(reqId, patch) {
  store.update(s => {
    const updateRow = r => { if (r && r.id === reqId) Object.assign(r, patch); };
    (s.requests || []).forEach(updateRow);
    (s.publicJobs || []).forEach(updateRow);
  });
}
async function act(action, payload = {}) {
  try { return await runAct(action, payload); }
  catch (e) { throw localizeError(e); }
}
async function runAct(action, payload = {}) {
  const id = idOf(payload);
  const reqId = payload && payload.id ? String(payload.id) : (id ? 'xp-' + id : '');
  if (action === 'create') {
    // create() 内部已经拉起支付，这里不能再付第二次。
    // 外层 tripId 是页面最终决定（外卖晚到时可能改成发到大厅），优先于 data 里的。
    const data = { ...(payload.data || payload) };
    if (payload.data && Object.prototype.hasOwnProperty.call(payload, 'tripId')) data.tripId = payload.tripId || '';
    if (payload.data && Object.prototype.hasOwnProperty.call(payload, 'couponId')) data.couponId = payload.couponId || '';
    // 2026-11-26: a runner can see their own trip in the hall but must not put their own order into it
    const st0 = store.get();
    if (data.tripId && [].concat(st0.trips || [], st0.openTrips || [], st0.publicTrips || []).some((t) => t.id === String(data.tripId) && t.isRunner)) {
      throw Error(say('这是你自己的行程，不能把自己的订单加进来。', 'This is your own trip. You canʼt add your own order to it.'));
    }
    return create(data);
  }
  if (action === 'payOrder') return pay(id);
  if (action === 'accept' || action === 'acceptBoxes') {
    const reqIds = normalizeXpIds(payload);
    if (!reqIds.length) throw Error(say('缺少订单 ID', 'Missing order ID'));
    const results = [];
    const acceptedIds = [];
    let raceErr = null;
    for (const one of reqIds) {
      try {
        const taken = await api.post('/api/orders/' + numIdOf(one) + '/accept', { campus: tc.currentCampus() });
        results.push(taken);
        // a Survey for many people answers with the runner's own order, not the post
        acceptedIds.push(taken && taken.order && taken.order.parent_order_id ? 'xp-' + taken.order.id : one);
      } catch (e) {
        // 只有服务端明确确认「我自己已经接下了这单」才能当幂等成功；
        // 如果是被其他跑手抢走了（ORDER_TAKEN / NOT_PENDING / 409），绝不能调用 acceptLocally 造出 ¥0.00 空行程。
        const maybeRace = (e && (e.code === 'ALREADY_ACCEPTED' || e.code === 'ORDER_TAKEN' || e.code === 'ALREADY_TAKEN' || e.code === 'NOT_PENDING' || e.status === 409))
          || /已接单|已被接|抢走|ALREADY/i.test((e && e.message) || '');
        if (!maybeRace) throw e;
        await mine().catch(() => []);
        await hall().catch(() => []);
        const mineNow = (store.get().requests || []).find(r => r.id === one && r.isRunner);
        if (mineNow) {
          results.push({ ok: true, already: true, order: { id: numIdOf(one) } });
          acceptedIds.push(one);
        } else {
          raceErr = e;
        }
      }
    }
    if (!acceptedIds.length) {
      await hall().catch(() => []);
      throw raceErr || Object.assign(Error(say('手慢了一步，这单被其他同学抢走了', 'Someone else just took this order.')), { code: 'ORDER_TAKEN' });
    }
    await mine().catch(() => []);
    await hall().catch(() => []);
    const trip = acceptLocally(acceptedIds, results);
    return { id: trip.id, trip, results, ok: true };
  }
  if (action === 'tripOffer') {
    const row = (store.get().requests || []).find(r => r.id === reqId) || {};
    const trip = tripNum(payload.tripId || row.offeredTripId);
    if (!trip || !id) throw Error(say('这笔加入请求已失效，请刷新行程', 'This request is no longer available. Refresh the trip.'));
    const decision = payload.decision === 'accept' ? 'accept' : 'decline';
    const res = await api.post('/api/trips/' + trip + '/offers/' + id, { decision });
    if (decision === 'decline') {
      store.update(s => { s.requests = (s.requests || []).filter(r => !(r.id === reqId && r.fromOffer)); });
    }
    await mine().catch(() => []);
    await loadTrips();
    return res;
  }
  if (action === 'pickup') {
    const row = (store.get().requests || []).find(r => r.id === reqId);
    const res = row && ['collected', 'delivered', 'confirmed'].includes(row.status)
      ? { ok: true, idempotent: true }
      : await api.post('/api/orders/' + id + '/status', { status: 'picked_up' });
    const codes = row && Array.isArray(row.codes) ? row.codes.slice() : [];
    updateRequestLocally(reqId, { status: 'collected', collectedAt: (row && row.collectedAt) || Date.now(), collected: codes });
    store.update(s => {
      const t = (s.trips || []).find(x => (x.requestIds || []).includes(reqId));
      if (t && t.requestIds.every(rid => { const r = (s.requests || []).find(x => x.id === rid); return r && r.status === 'collected'; })) {
        t.phase = 'deliver';
      }
    });
    return res;
  }
  if (action === 'deliver' || action === 'taskDone') {
    const row = (store.get().requests || []).find(r => r.id === reqId);
    if (row && ['delivered', 'confirmed'].includes(row.status)) {
      return { ok: true, idempotent: true };
    }
    // 后端状态机要求 accepted → picked_up → completed；其他任务没有单独的「已取件」步骤，先推到 picked_up
    if (action === 'taskDone' || (row && row.status === 'taken')) {
      await api.post('/api/orders/' + id + '/status', { status: 'picked_up' }).catch(() => null);
    }
    const photos = Array.isArray(payload.photos) ? payload.photos.filter(Boolean) : [];
    const res = await api.post('/api/orders/' + id + '/status', { status: 'completed', photo: payload.photo || '', note: payload.note || '', ...(photos.length > 1 ? { photos } : {}) });
    updateRequestLocally(reqId, { status: 'delivered', deliveredAt: Date.now(), ...(payload.photo ? { photo: fullAvatar(payload.photo) } : {}), ...(photos.length > 1 ? { deliveryPhotos: photos.map(fullAvatar) } : {}), ...(payload.note ? { completionNote: payload.note } : {}) });
    return res;
  }
  if (action === 'confirm') {
    const res = await api.post('/api/orders/' + id + '/confirm-complete', {});
    updateRequestLocally(reqId, { status: 'confirmed', confirmedAt: Date.now() });
    // 结单后立刻同步积分/小鱼干，喂食页和「我的」角标不用等下次冷启动
    await syncLoyalty().catch(() => null);
    return res;
  }
  if (action === 'cancel') {
    const res = await api.post('/api/orders/' + id + '/cancel', { cancel_reason: payload.reason || payload.cancelReason || '' });
    const row = (store.get().requests || []).find(r => r.id === reqId);
    const refundAmount = row
      ? (row.paymentStatus === 'unpaid' ? '0.00' : row.pool ? (row.pool.left * row.pool.shareCents / 100).toFixed(2) : Math.max(0, Number(row.reward || 0) - Number(row.discount || 0)).toFixed(2))
      : undefined;
    updateRequestLocally(reqId, { status: 'cancelled', cancelledAt: Date.now(), ...(refundAmount !== undefined ? { refundAmount } : {}) });
    return res;
  }
  // 2026-12-14 (user): finish a survey early (docs/survey-server.md)
  if (action === 'finishSurvey') {
    const res = await api.post('/api/orders/' + id + '/finish', {});
    const row = (store.get().requests || []).find(r => r.id === reqId), p = row && row.pool;
    if (p) updateRequestLocally(reqId, { pool: { ...p, ended: true, refundCents: p.left * p.shareCents, left: 0 }, ...(p.taken === p.done ? { status: 'confirmed', confirmedAt: Date.now() } : {}) });
    return res;
  }
  if (action === 'editTask') {
    const title = String(payload.title || '').trim();
    const res = await api.post('/api/orders/' + id + '/task-title', { title });
    updateRequestLocally(reqId, { title });
    return res;
  }
  if (action === 'changeTaskDeadline') {
    const dueAt = Number(payload.dueAt) || 0;
    const res = await api.post('/api/orders/' + id + '/task-deadline', { due_at: dueAt });
    updateRequestLocally(reqId, { dueAt });
    return res;
  }
  if (action === 'runnerCancel') {
    const res = await api.post('/api/orders/' + id + '/quit', { reason: payload.reason || payload.cancelReason || '' });
    updateRequestLocally(reqId, { status: 'waiting', runnerId: null, isRunner: false, takenAt: 0, collected: [] });
    store.update(s => {
      for (const t of (s.trips || [])) {
        if ((t.requestIds || []).includes(reqId)) {
          t.requestIds = t.requestIds.filter(x => x !== reqId);
          if (!t.requestIds.length && (!t.serverTrip || !(t.joinUntil > Date.now()))) t.cancelled = true;
        }
      }
    });
    return res;
  }
  if (action === 'startTrip') {
    const data = payload.data || {};
    if (data.selfRequestId) throw Error(say('请先处理自己的待接单，再发起行程。', 'Handle your own waiting order before starting a trip.'));
    const ids = (data.requestIds || []).map(numIdOf).filter(Boolean);
    const body = {
      campus: tc.currentCampus(),
      request_key: payload.operationId || ('trip-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8)),
      order_ids: ids,
      category: data.category,
      station: data.station, stations: Array.isArray(data.stations) ? data.stations : undefined,
      pickupAddress: data.pickupAddress || '', waypoint: data.waypoint || '',
      destinationType: data.destinationType || 'dorm',
      dorm: data.dorm, dorms: Array.isArray(data.dorms) ? data.dorms : undefined,
      deliveryAddress: data.deliveryAddress || '',
      capacity: data.capacity,
      // 服务端按 when/time/duration 计算出发与截止时间（不认 depart 字段）
      when: data.when, time: data.time, duration: data.duration,
      note: data.note,
    };
    const trip = await api.post('/api/trips', body);
    const localId = 'xp-trip-' + (trip && trip.id);
    // 新建行程还没有订单，mine() 不会把它带回来；本地先存一份，行程页才能打开
    const minutes = Number(body.duration) || 0;
    store.update((st) => {
      st.trips = st.trips || [];
      st.trips = [{
        id: localId, xpId: Number(trip && trip.id) || 0, serverTrip: true, isRunner: true,
        campusId: (st.profile || {}).campusId || 'sip',
        category: body.category, station: body.station || '', dorm: body.dorm || '',
        dorms: body.dorms || (body.dorm ? [body.dorm] : []), destinationType: body.destinationType,
        deliveryAddress: body.deliveryAddress, capacity: body.capacity || 1, remaining: body.capacity || 1,
        joinUntil: body.when === 'now' && minutes ? Date.now() + minutes * 60000 : 0,
        depart: 'Now', phase: 'collect',
        requestIds: (ids || []).map((n) => 'xp-' + n), cancelled: false, createdAt: Date.now(),
      }, ...st.trips.filter((t) => t.id !== localId)];
    });
    await mine().catch(() => []);
    await loadTrips();
    return { id: localId, trip };
  }
  if (action === 'leave' || action === 'endEmpty') {
    const tripRow = (store.get().trips || []).find(t => t.id === reqId) || {};
    // 直接从大厅接的单没有服务端行程（本地按订单号拼的 xp-trip-N），不能拿去调行程接口
    const tripId = tripNum(tripRow.xpId || reqId);
    if (tripId && (tripRow.serverTrip || !tripRow.id)) {
      await api.post('/api/trips/' + tripId + (action === 'leave' ? '/leave' : '/end'), {});
    }
    store.update((st) => {
      st.openTrips = (st.openTrips || []).filter((t) => t.id !== reqId);
      st.publicTrips = (st.publicTrips || []).filter((t) => t.id !== reqId);
      st.trips = (st.trips || []).map((t) => (t.id !== reqId ? t
        : action === 'leave' ? { ...t, phase: 'deliver', joinUntil: 0 }
        : { ...t, phase: 'ended', cancelled: true, joinUntil: 0 }));
    });
    await loadTrips();
    return { ok: true };
  }
  // Yuni 钓鱼/喂食/衣柜：老版客户端就是这么调的（/api/loyalty/yuni/:action）
  if (['yuniBuy', 'yuniWear', 'yuniFish', 'yuniFeed', 'yuniTestPoints', 'yuniTestRound'].includes(action)) {
    const map = { yuniBuy: 'buy', yuniWear: 'wear', yuniFish: 'fish', yuniFeed: 'feed', yuniTestPoints: 'test-points', yuniTestRound: 'test-round' };
    // 3 秒内同参数只发一次：连点/动画重入会拿到同一个 request_key，
    // 服务端直接回放上次结果，而不是第二次报「这条鱼已经喂过」。
    const slot = Math.floor(Date.now() / 3000);
    const sig = [action, payload.index, payload.fish, payload.item, payload.slot].join(':');
    const request_key = payload.operationId || ('yuni-' + action + '-' + slot + '-' + sig.length + '-' + Math.abs(sig.split('').reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7)));
    try {
      const res = await api.post('/api/loyalty/yuni/' + map[action], {
        request_key,
        item: payload.item, slot: payload.slot, landed: payload.landed, perfect: payload.perfect,
        index: payload.index, fish: payload.fish,
      });
      await syncLoyalty().catch(() => null);
      return res;
    } catch (e) {
      if (payload.operationId && e && (e.code === 'YUNI_FISH' || e.status === 409)) {
        await syncLoyalty().catch(() => null);
        return { already: true };
      }
      throw e;
    }
  }
  if (action === 'messages') {
    const row = (store.get().requests || []).find(r => numIdOf(r.id) === numIdOf(reqId)) || {};
    return loadMessages(reqId, await resolvePeer(reqId, row));
  }
  if (action === 'riderPhoto') {
    const rawPhotos = [...new Set([].concat(payload.photos || payload.photo || []).filter(x => typeof x === 'string' && x))].slice(0, 3);
    const displayPhotos = fullMediaList(rawPhotos).slice(0, 3);
    const caps = (store.get() || {}).orderCapabilities || {};
    if (caps.riderPhotos && id) {
      const serverPhotos = rawPhotos.map(u => String(u).replace(/^https?:\/\/[^/]+(?=\/uploads\/orders\/)/i, ''));
      const res = await api.post('/api/orders/' + id + '/rider-photos', {
        photos: serverPhotos,
        append: payload.replace === true ? false : !Array.isArray(payload.photos),
      });
      const saved = fullMediaList((res && Array.isArray(res.photos)) ? res.photos : displayPhotos).slice(0, 3);
      store.update(s => {
        if (s.riderPhotoCache && s.riderPhotoCache[reqId]) { const c = { ...s.riderPhotoCache }; delete c[reqId]; s.riderPhotoCache = c; }
        if (s.pendingRiderPhotos && s.pendingRiderPhotos[reqId]) { const p = { ...s.pendingRiderPhotos }; delete p[reqId]; s.pendingRiderPhotos = p; }
        (s.requests || []).forEach(r => { if (r.id === reqId) { r.riderPhotos = saved.slice(); r.riderPhoto = saved[0] || ''; } });
      });
      return res || { ok: true, photos: saved };
    }
    store.update(s => {
      const before = fullMediaList((s.riderPhotoCache || {})[reqId]);
      s.riderPhotoCache = { ...(s.riderPhotoCache || {}), [reqId]: displayPhotos };
      const fresh = rawPhotos.filter(p => !before.includes(fullAvatar(p)));
      const p = { ...(s.pendingRiderPhotos || {}) };
      const displaySet = new Set(displayPhotos);
      p[reqId] = [...new Set((p[reqId] || []).filter(x => displaySet.has(fullAvatar(x))).concat(fresh))];
      if (!p[reqId].length) delete p[reqId];
      s.pendingRiderPhotos = p;
      (s.requests || []).forEach(r => { if (r.id === reqId) { r.riderPhotos = displayPhotos.slice(); r.riderPhoto = displayPhotos[0] || ''; } });
    });
    await flushRiderPhotos(reqId).catch(() => {});
    return { ok: true };
  }
  if (action === 'message') {
    const isPhoto = !!payload.photo;
    const content = isPhoto ? '' : (payload.text || '');
    const reqRow = (store.get().requests || []).find(r => r.id === reqId);
    const peer = (await resolvePeer(reqId, reqRow)) || payload.peer || payload.with || '';
    if (id || peer) {
      // 按订单发消息（同一个人的历史对话不会串到新订单）
      const body = { content, ...(isPhoto ? { image: payload.photo } : {}) };
      await api.post(id ? '/api/messages/order/' + id : '/api/messages/peer/' + encodeURIComponent(String(peer)), body);
      // 先乐观上屏，GET 失败也不会让气泡消失
      store.update((st) => {
        (st.requests || []).forEach((r) => {
          if (numIdOf(r.id) !== numIdOf(reqId)) return;
          const list = Array.isArray(r.messages) ? r.messages : [];
          list.push({ id: 'local-' + Date.now(), text: isPhoto ? '' : content, photo: isPhoto ? fullAvatar(payload.photo) : '', at: Date.now(), mine: true });
          r.messages = list;
          r.unread = 0; r.supportUnread = 0;
        });
      });
      await loadMessages(reqId, peer, true);
      return { ok: true };
    }
    if (id) return api.post('/api/messages/order/' + id, { content, photo: payload.photo || '' });
    throw Error(say('缺少聊天对象', 'No one to message on this order'));
  }
  if (action === 'walletWithdraw') return api.post('/api/wallet/withdraw', { amount_cents: Number(payload.amount_cents) || 0 });
  if (action === 'upload') return upload(payload.filePath || payload.path);
  if (action === 'orderFeedbackSubmit') {
    const photo = payload.photo || (Array.isArray(payload.photos) ? payload.photos[0] : '') || '';
    const res = await api.post('/api/reports/order-feedback/' + id, {
      reason: payload.reason || '',
      content: payload.note || payload.detail || '',
      image: photo,
      request_key: payload.operationId || ('fb-' + id + '-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8)),
    });
    await loadOrderFeedback(id).catch(() => null);
    return res;
  }
  if (action === 'orderFeedbackResolve') {
    const res = await api.post('/api/reports/order-feedback/' + id + '/resolve', {});
    if (res && res.confirm) {
      await api.post('/api/orders/' + id + '/confirm-complete', {}).catch(() => null);
      await mine().catch(() => []);
    }
    await loadOrderFeedback(id).catch(() => null);
    return res;
  }
  if (action === 'report') {
    const photo = payload.photo || (Array.isArray(payload.photos) ? payload.photos[0] : '') || '';
    const res = await api.post('/api/reports/order-feedback/' + id, {
      reason: payload.reason || 'Something else',
      content: payload.note || payload.detail || '',
      image: photo,
      request_key: payload.operationId || ('fb-' + id + '-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8)),
    });
    await loadOrderFeedback(id).catch(() => null);
    return res;
  }
  if (action === 'supportRequest' || action === 'supportMessage' || action === 'supportReply') {
    const res = await api.post('/api/cs/messages', {
      content: payload.text || '',
      image: payload.photo || '',
      type: payload.photo ? 'image' : 'text',
      topic: payload.topic || '',
    });
    await loadSupport();
    return res;
  }
  if (action === 'rewardsInit') {
    const coupons = await require('./xp-rewards').load();
    return { ok: true, coupons };
  }
  if (action === 'redeemPromo') {
    const res = await api.post('/api/coupons/redeem', { code: String(payload.code || '').trim() });
    await require('./xp-rewards').load().catch(() => []);
    return res;
  }
  if (action === 'preferences') {
    store.update(s => { s.preferences = { ...(s.preferences || {}), ...(payload.values || {}) }; });
    return { ok: true, preferences: store.get().preferences };
  }
  if (action === 'receiptPhotos') {
    const photos = (Array.isArray(payload.photos) ? payload.photos : [])
      .map(x => (x && typeof x === 'object' ? (x.url || x.fileID || '') : String(x || ''))).filter(Boolean).slice(0, 3);
    const res = await api.post('/api/orders/' + id + '/receipt-photos', { photos });
    if (!res || res.ok === false) throw Error((res && res.message) || say('小票上传失败', 'Could not save receipt photos'));
    if (res.order) {
      const updated = toRequest(res.order, { defaultMine: false });
      updateRequestLocally(reqId, { receiptPhotos: updated.receiptPhotos });
    }
    return res;
  }
  if (action === 'orderFeedbackRead') {
    if (id) await api.post('/api/reports/order-feedback/' + id + '/read', {}).catch(() => null);
    updateRequestLocally(reqId, { supportUnread: 0 });
    return { ok: true };
  }
  if (action === 'ackLoyaltyNotice') {
    store.update(s => {
      if (s.progression && Array.isArray(s.progression.notices)) {
        s.progression.notices = s.progression.notices.filter(n => n.id !== payload.id);
      }
    });
    return { ok: true };
  }
  if (action === 'foodArrived') {
    const res = await api.post('/api/orders/' + id + '/food-arrived', {});
    updateRequestLocally(reqId, { arrived: true, arrivalAt: Date.now() });
    await mine().catch(() => []);
    return res;
  }
  if (action === 'sealBroken') {
    const res = await api.post('/api/orders/' + id + '/seal-broken', {});
    updateRequestLocally(reqId, { sealReportedAt: Date.now() });
    await mine().catch(() => []);
    return res;
  }
  if (action === 'missingParcel') {
    const expected = Array.isArray(payload.expectedCodes) ? payload.expectedCodes
      : (Array.isArray(payload.expected_codes) ? payload.expected_codes : []);
    const res = await api.post('/api/orders/' + id + '/missing-parcel', {
      index: Number(payload.index),
      expected_codes: expected,
      request_key: payload.operationId || ('mp-' + id + '-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8)),
    });
    await mine().catch(() => []);
    await loadTrips().catch(() => []);
    return res;
  }
  if (action === 'closeMyOrders') {
    const res = await api.post('/api/orders/close-mine', {});
    await mine().catch(() => []);
    await loadTrips().catch(() => []);
    return res;
  }
  if (action === 'deleteAccount') {
    if (payload.confirm !== 'DELETE') throw Error(say('请确认注销当前账号', 'Confirm the deletion inside the app.'));
    if (payload.closeOrders === true) {
      await api.post('/api/orders/close-mine', {});
    }
    let uid = Number(myAccountId()) || 0;
    if (!uid) {
      const me = await api.get('/api/auth/me').catch(() => null);
      uid = Number(me && me.user && me.user.id) || 0;
    }
    const res = await api.post('/api/auth/close-account', { confirm: 'DELETE', account_id: uid });
    require('./util').clearAuth();
    store.update(s => { s.profile = { ...s.profile, loggedOut: true }; });
    return res;
  }
  if (action === 'raise' || action === 'taskTip') {
    // 2026-12-19: "Add to your offer" while waiting and "Tip your runner" on a taken task are paid with WeChat Pay
    // through /api/pay/raise (docs/parcel-server.md); the money joins the order and goes to the runner at settlement.
    const id = numIdOf(payload.id);
    const cents = Math.round(Number(payload.amount) * 100);
    if (!id || !Number.isSafeInteger(cents) || cents < 1) throw Error(say('请输入有效金额', 'Enter a valid amount'));
    const key = (action === 'taskTip' ? 'tip-' : 'offer-') + id + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    const res = await api.post('/api/pay/raise', { order_id: id, amount_cents: cents, [action === 'taskTip' ? 'tip_request_key' : 'offer_request_key']: key });
    if (!res || res.ok !== true) throw Error((res && res.message) || say('支付发起失败', 'Could not start the payment'));
    if (res.pay) {
      await new Promise((resolve, reject) => {
        wx.requestPayment({ ...res.pay, success: () => resolve(), fail: e => reject(Error(/cancel/i.test(String(e && e.errMsg || '')) ? say('支付已取消', 'Payment cancelled') : (e && e.errMsg) || say('支付失败', 'Payment failed'))) });
      });
    }
    let state = res;
    for (let i = 0; i < 5 && res.raise_id && !(state && state.status === 'paid'); i++) {
      state = await api.get('/api/pay/raise/' + res.raise_id + '/status').catch(() => null);
      if (state && state.status === 'paid') break;
      await new Promise(r => setTimeout(r, 600));
    }
    if (state && state.status === 'paid' && state.credited === false) throw Error(say('订单状态已变化，这笔钱会原路退回', 'The order changed; this payment will be refunded'));
    await mine().catch(() => []);
    return { ok: true };
  }
  if (action === 'invite') {
    const code = String(payload.code || '').trim();
    if (!code) throw Error(say('请输入邀请码', 'Enter an invite code'));
    const res = await api.post('/api/loyalty/invite', { code });
    await Promise.all([syncLoyalty().catch(() => null), require('./xp-rewards').load().catch(() => [])]);
    return res;
  }
  if (action === 'collectCoupon') {
    const cid = String(payload.campaignId || payload.id || '').trim();
    if (!cid) throw Error(say('缺少优惠券活动编号', 'Missing coupon campaign ID'));
    const res = await api.post('/api/coupons/campaigns/' + encodeURIComponent(cid) + '/claim', {});
    await require('./xp-rewards').load().catch(() => []);
    return res;
  }
  throw Error(say('这个功能暂时不能用', 'This isnʼt available yet'));
}
function uploadFileSize(filePath) {
  try {
    const fs = wx.getFileSystemManager && wx.getFileSystemManager();
    if (!fs || typeof fs.statSync !== 'function') return 0;
    const st = fs.statSync(filePath);
    return Number((st && (st.size || (st.stats && st.stats.size))) || 0) || 0;
  } catch (_) { return 0; }
}
async function prepareUploadImage(filePath) {
  if (!filePath || typeof wx.compressImage !== 'function') return filePath;
  const size = uploadFileSize(filePath);
  const isPng = /\.png(\?|$)/i.test(String(filePath));
  // 已经压好的 ≤250KB JPEG 不重复压缩；PNG 截图（常 800KB~1MB）或 >250KB 大图统一压成 ≤1280px JPEG，
  // 否则在 1Mbps 出口带宽下查看订单图会卡十几秒。
  if (!isPng && size > 0 && size <= 250 * 1024) return filePath;
  try {
    const compressed = await require('./image-input').compress(filePath);
    return compressed || filePath;
  } catch (_) {
    return filePath;
  }
}
async function upload(filePath, kind) {
  if (!filePath) return '';   // 没有照片就不要发起上传（空路径必然失败）
  const readyPath = await prepareUploadImage(filePath);
  const token = require('./util').getToken();
  return new Promise((resolve, reject) => {
    wx.uploadFile({
      // 送达凭证走 /api/orders/proof（/uploads/proofs/），客服聊天图走 /api/cs/upload（/uploads/cs/），
      // 头像走 /api/auth/avatar，其余订单/反馈图走 /api/orders/upload（/uploads/orders/）。
      url: require('./config').baseUrl + (kind === 'proof' ? '/api/orders/proof' : kind === 'avatar' ? '/api/auth/avatar' : kind === 'cs' ? '/api/cs/upload' : '/api/orders/upload'),
      filePath: readyPath,
      name: 'file',
      header: token ? { Authorization: 'Bearer ' + token } : {},
      success(res) {
        try {
          const d = JSON.parse(res.data || '{}');
          if (d && d.ok && d.url) resolve({ url: d.url, fileID: d.url });
          else reject(Error((d && d.message) || '上传失败'));
        } catch (e) { reject(e); }
      },
      fail(e) { reject(Error((e && e.errMsg) || '上传失败')); }
    });
  });
}
// 2026-12-15 (user): My messages showed the sticker code "[[uniearn-sticker:yuni-04]]" as the last message, and the
// default titles titleOf() saves ("外卖代取" etc.) stayed Chinese in English. Titles people typed are left as they are.
const DEFAULT_TITLE_EN = { '外卖代取': 'Takeaway', '快递代取': 'Parcels', '夜市代买': 'Night market' };
function threadText(text) {
  const t = String(text || '').trim();
  if (t === PLACEMENT_TAG) return say('[照片]', '[Photo]');
  if (/^\[\[uniearn-sticker:[a-z0-9_-]{1,40}\]\]$/.test(t)) return say('[贴纸]', '[Sticker]');
  return text || '';
}
async function messageThreads(){
  if (!require('./util').getToken()) return [];
  const res = await api.get('/api/messages/orders').catch(() => ({ list: [] }));
  return (res.list || []).map((t) => ({
    orderId: String(t.order_id), id: 'xp-' + t.order_id, title: say(t.title || '', DEFAULT_TITLE_EN[String(t.title || '').trim()] || t.title || ''),
    status: t.status || '', lastText: threadText(t.last_text), lastAt: parseTs(t.last_at) || 0, unread: Number(t.unread) || 0
  }));
}
module.exports = { act, create, pay, mine, hall, loadMoreCompleted, sync, loadTrips, support: loadSupport, loadSupport, loadOrderFeedback, upload, messageThreads, toRequest, bodyOf };
