// Display-ready route labels.
// Takeaway orders have no real station: the pickup place is the locker the customer chose
// (night-market orders use the shop name). Parcel orders use the translated station name.
// Destinations show the campus area plus the building, e.g. "文缘 D01".
const post = require('./post-copy');
const lockers = require('./takeaway-lockers');

// A parcel return runs the other way: from the student's dorm to the station.
function pickup(order = {}, language = 'zh') {
  return order.parcelReturn ? address(order, language) : source(order, language);
}
function destination(order = {}, language = 'zh') {
  return order.parcelReturn ? source(order, language) : address(order, language);
}

function source(order = {}, language = 'zh') {
  const zh = language !== 'en';
  const category = order.category;
  if (category === 'task') return '';
  if (category === 'takeout') {
    if (order.night) return order.shop || (zh ? '夜市摊位' : 'Night market stall');
    return lockers.label(order.pickupPoint, language) || place(order.station, language);
  }
  const tc = require('./taicang-campus');
  return (order.parcelReturn ? tc.returnStationLabel : tc.parcelStationLabel)(order.station, language) || post.label(order.station, language) || order.station || (zh ? '取件点' : 'Pickup point');
}

// A station field that may hold either a real station name or the takeaway placeholder.
function place(station, language = 'zh') {
  const zh = language !== 'en';
  if (!station || station === 'Takeaway pickup') return zh ? '外卖取餐点' : 'Takeaway pickup point';
  return require('./taicang-campus').parcelStationLabel(station, language) || post.label(station, language) || station;
}

// One label for a group of orders sharing a destination; joined when their pickups differ.
function group(orders = [], language = 'zh') {
  return [...new Set((orders || []).map(order => pickup(order, language)).filter(Boolean))].join(' · ');
}

function address(order = {}, language = 'zh') {
  const zh = language !== 'en';
  if (order.destinationType === 'place') {
    return [order.placeName, order.deliveryAddress || order.deliveryLocation].filter(Boolean).join(' · ') || order.dorm || '';
  }
  try {
    const loc = require('./hall-location').detail(order, language);
    // 芭菲 building names already include an area name ("文缘芭菲"), so the area is not repeated.
    const label = loc.area && loc.building && loc.building.includes(loc.area) ? loc.building : [loc.area, loc.building].filter(Boolean).join(' ');
    if (label) return label;
  } catch (_) { /* fall back to the stored dorm code */ }
  return order.dorm || '';
}

module.exports = { pickup, place, destination, group };
