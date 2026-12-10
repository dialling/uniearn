// Real XJTLU dorm data, synced from mini program 1 (xjtlu-run-no-run/utils/util.js).
// Building codes are language-neutral; area names and pickup points are bilingual.
const AREAS=[
  {id:'wenyuan',zh:'文缘',en:'Wenyuan',floors:23,buildings:['D01','D02','D03','D04','D05','D06']},
  {id:'wenxing',zh:'文星',en:'Wenxing',floors:6,buildings:['A01','A02','A03','A04','A05']},
  {id:'wencui',zh:'文萃',en:'Wencui',floors:23,buildings:['C01','C02','C03','C04','C05','C06','C07','C08','C09','C10']},
  {id:'wenhui',zh:'文荟',en:'Wenhui',floors:23,buildings:['B01','B02','B03','B04','B05','B06','B07','B08','B09','B10','B11','B12']},
  {id:'bafei',zh:'芭菲',en:'Bafei',floors:6,buildings:['文缘芭菲','文萃芭菲','文星芭菲','文荟芭菲']}
];
// 芭菲 has no lettered building codes, so its names need English labels. Plain "芭菲" is the older single-building value.
const BUILDING_EN={'文缘芭菲':'Wenyuan Bafei','文萃芭菲':'Wencui Bafei','文星芭菲':'Wenxing Bafei','文荟芭菲':'Wenhui Bafei','芭菲':'Bafei','1号楼':'Building 1','2号楼':'Building 2','3号楼':'Building 3','4号楼':'Building 4','5号楼':'Building 5','6号楼':'Building 6','7号楼':'Building 7'};
// 文缘 D01–D06、文萃 C01–C10、文荟 B01–B10 每栋 23 层；文星 A05 20 层，其余默认 6 层。
const FLOORS={D01:23,D02:23,D03:23,D04:23,D05:23,D06:23,C01:23,C02:23,C03:23,C04:23,C05:23,C06:23,C07:23,C08:23,C09:23,C10:23,B01:23,B02:23,B03:23,B04:23,B05:23,B06:23,B07:23,B08:23,B09:23,B10:23,B11:23,B12:23,A05:20};
const FLOOR_MAX=6;
const NO_FLOOR_SURCHARGE=['A05'];
const HIGH_FLOOR_AREA='wenxing',HIGH_FLOOR_MIN=3,HIGH_FLOOR_CENTS=100;
// Pickup points seen in mini program 1. English stays the stored value; zh is display only.
const STATIONS=[
  {value:'North gate',zh:'北门',en:'North gate'},
  {value:'South gate',zh:'南门',en:'South gate'},
  {value:'East gate',zh:'东门',en:'East gate'},
  {value:'Parcel station',zh:'快递站',en:'Parcel station'},
  {value:'Wenyuan Cainiao station',zh:'文缘菜鸟驿站',en:'Wenyuan Cainiao station'},
  {value:'Wenyuan takeaway locker',zh:'文缘外卖柜',en:'Wenyuan takeaway locker'},
  {value:'Hanlin Mama station',zh:'翰林妈妈驿站',en:'Hanlin Mama station'},
  {value:'North gate Cainiao station',zh:'北门菜鸟驿站',en:'North gate Cainiao station'},
  {value:'East gate JD point',zh:'东门京东快递点',en:'East gate JD point'}
];
function buildings(){return AREAS.reduce((a,x)=>a.concat(x.buildings),[]);}
function buildingsOf(areaId){const a=AREAS.find(x=>x.id===areaId);return a?a.buildings.slice():[];}
function areaOfBuilding(code){const b=String(code||'').trim().toUpperCase();return AREAS.find(a=>a.buildings.indexOf(b)>=0)||null;}
function isBuilding(code){return !!areaOfBuilding(code);}
function areaLabel(areaId,lang){const a=AREAS.find(x=>x.id===areaId);return a?(lang==='en'?a.en:a.zh):'';}
function buildingLabel(code,lang){const raw=String(code||'');if(!raw.trim()||raw==='Choose building')return lang==='en'?'Choose building':'选择楼栋';return lang==='en'&&BUILDING_EN[raw.trim()]||raw;}
function maxFloorOf(code){const b=String(code||'').trim().toUpperCase();if(b&&FLOORS[b])return FLOORS[b];return b?FLOOR_MAX:Math.max(FLOOR_MAX,...Object.values(FLOORS));}
function floorsOf(code){const out=[];for(let i=1;i<=maxFloorOf(code);i++)out.push(i);return out;}
// Room numbers derive floor automatically:
//  - explicit floor: 6楼6099 -> 6, 20楼05 -> 20, 二楼 -> 2, 5F -> 5
//  - 3-digit room (with optional prefix/suffix): 412 / 502室 / A03-502 / 502A -> 4 / 5
//  - 4-digit room: 1000..2399 -> first 2 digits (1201 -> 12, 1134 -> 11);
//    >= 2400 (Wenxing 4-digit rooms): 2nd digit 0 -> 1st digit (6099 -> 6, 5070 -> 5), else 2nd digit (8401 -> 4, 8219 -> 2).
const CN_FLOOR={'一':1,'二':2,'两':2,'三':3,'四':4,'五':5,'六':6,'七':7,'八':8,'九':9,'十':10};
function floorOfRoom(room){const s=String(room||'').trim();if(!s)return 0;const expNum=s.match(/(\d{1,2})\s*[楼层]/)||s.match(/(\d{1,2})\s*[Ff](?![A-Za-z])/)||s.match(/(?:^|[^A-Za-z0-9])[Ff]\s*(\d{1,2})(?![0-9])/);if(expNum){const f=Number(expNum[1]);if(f>=1&&f<=25)return f;}const expCn=s.match(/([一二两三四五六七八九十])\s*[楼层]/);if(expCn&&CN_FLOOR[expCn[1]])return CN_FLOOR[expCn[1]];const stripped=s.replace(/^[A-Za-z]\d{1,2}[\s\-—–_·,，]*/,'').replace(/(?:室|房|号房|宿舍|号)?\s*$/,'');const m=stripped.match(/^(\d{3,4})[A-Za-z]?$/);if(!m)return 0;const d=m[1],n=Number(d);if(d.length===3){const f=Math.floor(n/100);return f>=1?f:0;}const hi=Math.floor(n/100);if(hi>=10&&hi<=23)return hi;if(hi>=24){const d1=Number(d[0]),d2=Number(d[1]);return d2===0?(d1>=1?d1:0):(d2>=1?d2:0);}return 0;}
function highFloor(areaId,floor,code){const b=String(code||'').trim().toUpperCase();return areaId===HIGH_FLOOR_AREA&&Number(floor)>=HIGH_FLOOR_MIN&&NO_FLOOR_SURCHARGE.indexOf(b)<0;}
function stationLabel(value,lang){const s=STATIONS.find(x=>x.value===value);return s?(lang==='en'?s.en:s.zh):String(value||'');}
function stationValues(){return STATIONS.map(x=>x.value);}
module.exports={AREAS,FLOORS,FLOOR_MAX,NO_FLOOR_SURCHARGE,HIGH_FLOOR_AREA,HIGH_FLOOR_MIN,HIGH_FLOOR_CENTS,STATIONS,buildings,buildingsOf,areaOfBuilding,isBuilding,areaLabel,buildingLabel,maxFloorOf,floorsOf,floorOfRoom,highFloor,stationLabel,stationValues,areas:AREAS};
