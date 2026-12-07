const filters=require('./order-filters'),campus=require('./campus');
const areaEnglish={'文缘':'Wenyuan','文星':'Wenxing','文萃':'Wencui','文荟':'Wenhui','芭菲':'Bafei'};
const value=x=>String(x||'').trim();
// 2026-12-07 (user): Taicang dorms have lifts, so a runner doesnʼt need the room to choose a job. On Taicang the room stays
// off every open card (any service) and shows once a runner accepts. SIP is unchanged.
function roomHidden(order){const o=order||{};return o.status==='waiting'&&require('./taicang-campus').isTaicang(o.campusId);}
function canViewRoom(order){return !roomHidden(order);}
// the same text without room numbers ("Building 1 · Room 942" → "Building 1", "1号楼 942室" → "1号楼"), for titles students typed
function stripRoom(text){return String(text||'').replace(/\s*[·,]?\s*\bRoom\s*[A-Za-z0-9-]+/gi,'').replace(/\s*[A-Za-z0-9-]+\s*室(?!友)/g,'').replace(/\s*[·,:：]\s*$/,'').trim();}
function detail(order,language='zh',showRoom=canViewRoom(order)){
 const zh=language!=='en',place=order.destinationType==='place',location=filters.location(order),area=campus.areaOfBuilding(location.building||order.dorm)||require('./taicang-campus').areaOfBuilding(location.building||order.dorm);
 const areaLabel=area?(zh?area.zh:area.en):(zh?location.area:areaEnglish[location.area])||'';
 return {genderKey:['male','female'].includes(order.dormGender)?order.dormGender:'',showDorm:order.category!=='task'&&!place,
  gender:order.dormGender==='male'?(zh?'男寝':'Menʼs dorm'):order.dormGender==='female'?(zh?'女寝':'Womenʼs dorm'):'',
  area:areaLabel,building:campus.buildingLabel(location.building||value(order.dorm),language).replace(/^(Choose building|选择楼栋)$/,''),room:showRoom&&!place?value(order.room):''};
}
function group(orders,language='zh',showRoom){
 const rows=orders.map(r=>detail(r,language,showRoom===undefined?canViewRoom(r):showRoom)),join=key=>[...new Set(rows.map(r=>r[key]).filter(Boolean))].join(' / ');
 const genders=rows.filter((r,i)=>r.genderKey&&rows.findIndex(x=>x.genderKey===r.genderKey)===i).map(r=>({key:r.genderKey,label:r.gender}));
 return {genders,showDorm:rows.some(r=>r.showDorm),gender:join('gender'),area:join('area'),building:join('building'),room:join('room')};
}
function merge(summary,request){
 const result={...summary,...request};
 // Older request snapshots blanked hall fields; prefer the nonempty public value.
 for(const key of ['dormGender','room','pickupPoint','publicRoom'])if(!result[key]&&summary&&summary[key])result[key]=summary[key];
 return result;
}
module.exports={detail,group,merge,canViewRoom,roomHidden,stripRoom};
