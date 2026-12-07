const store=require('./store');
const tc=require('./taicang-campus');
const phoneHint='Enter an 11-digit mobile number that starts with 1.';
function validPhone(value){return /^1\d{10}$/.test(String(value||'').replace(/\s/g,''));}
const campus=require('./campus');
const stations=campus.stationValues();
const dorms=campus.buildings();
const names=['Study spot','Classroom','Roommate','Other'];
const suggestions=['In front of the main entrance','Outside the library','Classroom 302','Meet me at the building entrance'];
function normalize(a={}){
 const place=a.destinationType==='place';const out={accountId:a.accountId||'',campusId:tc.normalizeCampusId(a.campusId,'sip'),default:!!a.default};
 for(const k of ['id','name','station','dorm','room','owner','phone','pickupNote','dropNote','deliveryAddress','deliveryNote','area','locker'])out[k]=String(a[k]||'').trim();
 out.floor=place?0:(Number(a.floor)||0);if(!out.area&&out.dorm){const ar=campus.areaOfBuilding(out.dorm)||tc.areaOfBuilding(out.dorm);if(ar)out.area=ar.id;}
 out.phone=out.phone.replace(/\s/g,'');out.destinationType=place?'place':'dorm';
 out.dormGender=!place&&['male','female'].includes(a.dormGender)?a.dormGender:'';
 out.recipientGender=place&&['male','female'].includes(a.recipientGender)?a.recipientGender:'';
 out.name=out.name||(place?'Other':'My dorm');out.dropMode=place?'meet':(a.dropMode?a.dropMode==="lobby"?'lobby':'door':/lobby/i.test(out.dropNote)?'lobby':'door');
 if(place){out.room='';out.dorm=/library|图书馆/i.test(out.deliveryAddress)?'Library':/classroom|教室/i.test(out.deliveryAddress)?'Classroom':/sports|体育/i.test(out.deliveryAddress)?'Sports centre':'Campus meeting point';out.dropNote='Meet at the stated location';}
 else out.dropNote=out.dropMode==='lobby'?'Lobby · Iʼll come down':'At my door';
 return out;
}
function validate(a){const x=normalize(a);if(!x.station)throw Error('Choose where to collect.');if(x.destinationType==='place'){if(!x.deliveryAddress)throw Error('Describe exactly where to deliver.');if(x.deliveryAddress.length>500)throw Error('Keep the delivery address under 500 characters.');}else if(!x.dorm||x.dorm==='Choose building'||!x.room)throw Error('Choose your building and add a room.');if(x.destinationType!=='place'&&x.campusId!=='taicang'&&campus.isBuilding(x.dorm)){if(x.floor&&(x.floor<1||x.floor>campus.maxFloorOf(x.dorm)))throw Error('That floor does not exist in this building.');const ar=campus.areaOfBuilding(x.dorm);if(x.area&&ar&&x.area!==ar.id)throw Error('That building is not in the chosen area.');}if(!x.owner)throw Error('Add the name on the order.');if(!validPhone(x.phone))throw Error(phoneHint);return x;}
function scoped(service){
 const parcel=service==='parcel',key='routes';
 function currentCampusId(s){return tc.normalizeCampusId(s&&s.profile&&s.profile.campusId,'sip');}
 function sameScope(v,owner,cid){return (!v.accountId||v.accountId===owner)&&tc.normalizeCampusId(v.campusId,'sip')===cid;}
 function scopedValidate(a){const cid=tc.currentCampus();return validate(parcel?{...a,campusId:a&&a.campusId||cid,station:a.station||'Parcel delivery'}:{...a,campusId:a&&a.campusId||cid});}
 /* 2026-12-07 (user: the gender rule is common, not only Taicang): a dorm address saved without menʼs / womenʼs dorms (older ones,
    or ones the parcel / takeaway forms saved for you) takes it from the studentʼs verified gender, then their other saved dorm
    addresses on any campus, so every service on every campus posts it as the orderʼs dorm type */
 function fallbackGender(s,owner){const ok=g=>['male','female'].includes(g)?g:'',v=ok(((s.profile||{}).verification||{}).gender);if(v)return v;const r=(s[key]||[]).find(x=>(!x.accountId||x.accountId===owner)&&x.destinationType!=='place'&&ok(x.dormGender));return r?r.dormGender:'';}
 function list(){const s=store.get(),owner=s.profile.accountId||'local',cid=currentCampusId(s),fb=fallbackGender(s,owner);return (s[key]||[]).filter(x=>sameScope(x,owner,cid)).map(normalize).map(x=>x.destinationType!=='place'&&!x.dormGender&&fb?{...x,dormGender:fb}:x);}
 function save(a){const x=scopedValidate(a);store.update(s=>{const owner=s.profile.accountId||'local',cid=currentCampusId(s);s[key]=(s[key]||[]).map(v=>({...v,accountId:v.accountId||owner,campusId:tc.normalizeCampusId(v.campusId,'sip')}));const own=s[key].filter(v=>sameScope(v,owner,cid)),old=own.find(v=>v.id===x.id);if(x.id&&!old)throw Error('This saved route is unavailable.');x.id=x.id||'route'+s.nextId++;x.accountId=owner;x.campusId=cid;x.default=old?!!old.default:!own.length;const i=s[key].findIndex(v=>v.id===x.id);if(i>=0)s[key][i]={...x};else s[key].push({...x});if(!parcel&&x.destinationType==='dorm'&&x.name==='My dorm'){s.profile.dorm=x.dorm;s.profile.room=x.room;s.profile.pickup=x.station;}});return {...x};}
 function setDefault(id){store.update(s=>{const owner=s.profile.accountId||'local',cid=currentCampusId(s);(s[key]||[]).forEach(v=>{if(sameScope(v,owner,cid))v.default=v.id===id;});});}
 function remove(id){store.update(s=>{const owner=s.profile.accountId||'local',cid=currentCampusId(s);s[key]=(s[key]||[]).filter(v=>!(v.id===id&&sameScope(v,owner,cid)));const own=s[key].filter(v=>sameScope(v,owner,cid));if(own.length&&!own.some(v=>v.default))own[0].default=true;});}
 return {phoneHint,validPhone,stations,dorms,names,suggestions,normalize,validate:scopedValidate,list,save,setDefault,remove,display,phoneMask,formatPhone,campus,buildingLabel:lang=>campus.buildingLabel,dormLabel:(code,lang)=>campus.buildingLabel(code,lang),stationLabel:(v,lang)=>campus.stationLabel(v,lang),areas:campus.areas,buildingsOf:area=>campus.buildingsOf(area)};
}
function display(a){if(a.destinationType==='place')return a.deliveryAddress;const zh=store.get().language!=='en',b=a.dorm?campus.buildingLabel(a.dorm,zh?'zh':'en'):(zh?'选择楼栋':'Choose building'),f=Number(a.floor)||0,room=a.room||'—';return zh?b+(f?' '+f+'楼 ':' ')+room:b+(f?' floor '+f:'')+' '+room;}
function formatPhone(value){const phone=String(value||'').replace(/\s/g,'');return validPhone(phone)?phone.slice(0,3)+' '+phone.slice(3,7)+' '+phone.slice(7):phone;}
function phoneMask(p){return /^1\d{10}$/.test(p||'')?p.slice(0,3)+'****'+p.slice(-4):'';}
module.exports={...scoped('takeaway'),forService:scoped};
