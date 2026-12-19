// 太仓校区位置配置空位（与园区校区 utils/campus.js、utils/takeaway-lockers.js 完全独立）
// 后续拿到太仓校区的宿舍楼、外卖柜、快递驿站表格后，只需填这里即可自动生效，无需改动页面逻辑。
//
// 数据格式示例（填入后自动启用下拉选择，留空时自动降级为手动输入）：
// AREAS: [
//   { id: 'tc-dorm-a', zh: '示例宿舍区A', en: 'Dorm Area A', floors: 12, buildings: ['T01', 'T02'] }
// ]
// FLOORS: { T01: 12, T02: 12 }
// TAKEAWAY_LOCKERS: [
//   { id: 'tc-locker-1', value: '太仓示例外卖柜1号', en: 'Taicang Takeaway Locker 1' }
// ]
// PARCEL_STATIONS: [
//   ['太仓菜鸟驿站', 'Taicang Cainiao Station']
// ]

const store = require('./store');

const AREAS = [
  { id: 'tc-dorm', zh: '太仓宿舍区', en: 'Taicang Dorms', floors: 20, buildings: ['1号楼', '2号楼', '3号楼', '4号楼', '5号楼', '6号楼', '7号楼'] },
];

const FLOORS = {
  '1号楼': 20, '2号楼': 20, '3号楼': 20, '4号楼': 20, '5号楼': 20, '6号楼': 20, '7号楼': 20,
};

const TAKEAWAY_LOCKERS = [
  { id: 'tc-a-east', value: '西交利物浦太仓校区A栋东门门口美团外卖柜', en: 'Taicang Campus Building A East Gate Meituan locker' },
  { id: 'tc-d-library', value: '西交利物浦太仓校区D栋图书馆门口美团外卖柜', en: 'Taicang Campus Building D Library Meituan locker' },
  { id: 'tc-e', value: '西交利物浦太仓校区E栋门口美团外卖柜', en: 'Taicang Campus Building E Meituan locker' },
  { id: 'tc-g', value: '西交利物浦太仓校区G栋门口美团外卖柜', en: 'Taicang Campus Building G Meituan locker' },
  { id: 'tc-h-admin', value: '西交利物浦太仓校区行政楼H栋门口美团外卖柜', en: 'Taicang Campus Admin Building H Meituan locker' },
  { id: 'tc-qc-1', value: '太仓青草巷广场1号楼', en: 'Taicang Qingcaoxiang Plaza Building 1' },
  { id: 'tc-qc-2', value: '太仓青草巷广场2号楼', en: 'Taicang Qingcaoxiang Plaza Building 2' },
  { id: 'tc-qc-3', value: '太仓青草巷广场3号楼', en: 'Taicang Qingcaoxiang Plaza Building 3' },
  { id: 'tc-qc-4', value: '太仓青草巷广场4号楼', en: 'Taicang Qingcaoxiang Plaza Building 4' },
];

const PARCEL_STATIONS = [
  ['菜鸟驿站(太仓青草巷广场二十一号店)', 'Cainiao Station (Taicang Qingcaoxiang Plaza No. 21)'],
];

function normalizeCampusId(raw, fallback = 'sip') {
  const v = String(raw || '').trim().toLowerCase();
  if (v === 'taicang' || v === 'tc' || v === '太仓' || v === '太仓校区') return 'taicang';
  if (v === 'sip' || v === '园区' || v === '园区校区') return 'sip';
  return fallback;
}

function currentCampus() {
  const p = (store.get() && store.get().profile) || {};
  return normalizeCampusId(p.campusId, 'sip');
}

function isTaicang(campusId) {
  return normalizeCampusId(campusId || currentCampus(), 'sip') === 'taicang';
}

function minPrice(campusId) {
  return isTaicang(campusId) ? 2 : 3;
}

function minPriceCents(campusId) {
  return minPrice(campusId) * 100;
}

function campusLabel(campusId, lang = 'zh') {
  const tc = normalizeCampusId(campusId, 'sip') === 'taicang';
  if (lang === 'en') return tc ? 'Taicang campus' : 'SIP campus';
  return tc ? '太仓校区' : '园区校区';
}

function campusShortLabel(campusId, lang = 'zh') {
  const tc = normalizeCampusId(campusId, 'sip') === 'taicang';
  if (lang === 'en') return tc ? 'Taicang' : 'SIP';
  return tc ? '太仓' : '园区';
}

function buildings() {
  return AREAS.reduce((a, x) => a.concat(x.buildings || []), []);
}

function areaOfBuilding(code) {
  const b = String(code || '').trim().toUpperCase();
  if (!b) return null;
  return AREAS.find(a => (a.buildings || []).some(x => String(x).toUpperCase() === b)) || null;
}

// English names of the SIP stations for parcel returns (stored in Chinese when the post was made in Chinese).
const SIP_STATION_EN = { '翰林妈妈驿站': 'Hanlin Mama station', '翰林兔喜': 'Hanlin Tuxi', '文缘菜鸟驿站': 'Wenyuan Cainiao station', '文星A03快递站': 'Wenxing A03 parcel station' };

function parcelStationLabel(value, lang = 'zh') {
  const raw = String(value || '').trim();
  if (!raw) return '';
  const hit = PARCEL_STATIONS.find(([zhName, enName]) => zhName === raw || enName === raw);
  if (!hit) return '';
  return lang === 'en' ? (hit[1] || hit[0]) : hit[0];
}

// Station label for a parcel return; pickups keep parcelStationLabel.
function returnStationLabel(value, lang = 'zh') {
  return (lang === 'en' && SIP_STATION_EN[String(value || '').trim()]) || parcelStationLabel(value, lang);
}

module.exports = {
  AREAS,
  FLOORS,
  TAKEAWAY_LOCKERS,
  PARCEL_STATIONS,
  normalizeCampusId,
  currentCampus,
  isTaicang,
  minPrice,
  minPriceCents,
  campusLabel,
  campusShortLabel,
  buildings,
  areaOfBuilding,
  parcelStationLabel,
  returnStationLabel,
};
