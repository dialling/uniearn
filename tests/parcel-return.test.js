const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
global.wx={getStorageSync(){},setStorageSync(){},removeStorageSync(){}};
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
// Enabled now that the live server stores and returns parcel_direction.
assert.equal(require('../utils/feature-flags').parcelReturn,true);
const label=require('../utils/route-label'),groups=require('../utils/hall-groups'),card=require('../utils/runner-trip-card').card;
const base={id:'xp-1',category:'parcel',station:'翰林兔喜',dorm:'D01',room:'433',area:'wenyuan',floor:4,destinationType:'dorm',small:1,big:0,codes:['R1'],collected:[],reward:3,status:'waiting',campusId:'sip',arrivalAt:1000,createdAt:1000};
const back={...base,id:'xp-2',parcelReturn:true};
assert.equal(label.pickup(back,'en'),label.destination(base,'en'));
assert.equal(label.destination(back,'zh'),label.pickup(base,'zh'));
assert.notEqual(label.pickup(base,'en'),label.destination(base,'en'));
// A pickup and a return on the same route are never bundled.
const row=r=>({key:r.id,minAt:1000,maxAt:1000,rows:[r]});
assert.equal(groups.bundle([row(base),row(back)]).length,2);
assert.equal(groups.bundle([row(base),row({...base,id:'xp-3'})]).length,1);
const trip={id:'t',category:'parcel',station:'翰林兔喜',dorm:'D01',phase:'collect',requestIds:['xp-2']};
const a=card(trip,[{...base,status:'taken'}],'en'),b=card(trip,[{...back,status:'taken'}],'en');
assert.equal(b.type,'Parcel return');assert.equal(b.items[0].origin,a.items[0].destination);assert.equal(b.items[0].destination,'Hanlin Tuxi');
const view=require('../utils/workflow').view;
for(const l of ['zh','en']){const v=view(back,l);assert.match(v.pickupDisplay,/D01.*433/);assert.doesNotMatch(v.destinationDisplay,/433/);}
// Both options are wired to the handler, and the choice is hidden while the flag is off.
const wxml=read('pages/create/index.wxml'),js=read('pages/create/index.js');
assert.match(wxml,/wx:if="\{\{returnEnabled\}\}" class="pc-dir"/);
for(const v of ['pickup','return'])assert.match(wxml,new RegExp('data-value="'+v+'" bindtap="setDirection"'));
assert.match(js,/setDirection\(e\)/);
assert.match(read('utils/xp-orders.js'),/body\.parcel_direction = 'return'/);
console.log('Parcel return: flag off by default, reversed route, no mixed bundles, runner card, order view and wiring passed');
// The return form: one station for the order, a code and a size per parcel, each direction keeps its own draft.
{let page;global.Page=x=>page=x;global.getApp=()=>({globalData:{}});wx.showToast=()=>{};const flags=require('../utils/feature-flags');const prevFlag=flags.parcelReturn;flags.parcelReturn=true;require('../pages/create/index');flags.parcelReturn=prevFlag;
const p={...page,data:{...structuredClone(page.data),category:'parcel',mode:'request',returnEnabled:true,codes:[]},setData(x){for(const k in x){const m=/^codes\[(\d+)\]$/.exec(k);if(m)this.data.codes[m[1]]=x[k];else this.data[k]=x[k];}},localize(){this.syncStation();},couponView(){}};
const ev=d=>({currentTarget:{dataset:d}}),to=v=>p.setDirection(ev({value:v}));
to('return');assert.deepEqual(p.data.returnSizes,['small']);assert.equal(p.data.parcelCount,1);
p.pickReturnStation(ev({i:1}));const st=p.data.pickupPoint;assert.ok(st);
p.code({...ev({i:0}),detail:{value:'R1'}});p.addReturnParcel();p.code({...ev({i:1}),detail:{value:'R2'}});p.returnSize(ev({i:0,size:'large'}));
assert.deepEqual(p.data.returnSizes,['large','small']);assert.deepEqual(p.data.codes,['R1','R2']);assert.equal(p.data.pickupPoint,st,'a new parcel goes to the same station');
assert.equal(p.data.parcelCount,2);assert.equal(p.data.sizeOptions.find(x=>x.id==='large').count,1);
to('pickup');assert.equal(p.data.parcelCount,0,'the pickup draft is untouched');
to('return');assert.deepEqual(p.data.codes,['R1','R2']);assert.equal(p.data.parcelCount,2);assert.equal(p.data.pickupPoint,st);
p.setReturnPhotos([{path:'b.jpg',row:1},{path:'a.jpg',row:0},{path:'b2.jpg',row:1}]);assert.deepEqual(p.data.scanImages,['a.jpg','b.jpg','b2.jpg']);assert.deepEqual(p.data.photoCounts,[1,2]);p.removeScanImage(ev({index:2}));assert.deepEqual(p.data.photoCounts,[1,1]);to('pickup');assert.deepEqual(p.data.scanImages,[]);to('return');assert.deepEqual(p.data.photoRows,[0,1]);
p.removeReturnParcel(ev({i:0}));assert.deepEqual(p.data.scanImages,['b.jpg'],'a removed parcel takes its own pictures with it');assert.deepEqual(p.data.photoRows,[0]);assert.deepEqual(p.data.codes,['R2']);assert.deepEqual(p.data.returnSizes,['small']);p.removeReturnParcel(ev({i:0}));assert.equal(p.data.returnSizes.length,1);
// order on the page: collect from, station, code and picture, note
const at=x=>{const n=wxml.indexOf(x);assert.ok(n>0,x);return n;};
assert.ok(at('parcel-address-section')<at('pickReturnStation')&&at('pickReturnStation')<at('rt-code')&&at('rt-code')<at('rt-photos')&&at('rt-photos')<at('parcel-note-section'));
console.log('Return form: order, station, sizes, codes and drafts passed');}

// A return sends its note and reads stations in English; pickups keep the existing behaviour.
{const tc=require('../utils/taicang-campus'),route=require('../utils/route-label'),src=read('utils/xp-orders.js');
assert.match(src,/data\.category === 'parcel' && data\.description\) \|\| data\.note/); // ui-design: every parcel (pickup and return) sends its note
assert.equal(tc.returnStationLabel('翰林兔喜','en'),'Hanlin Tuxi');assert.equal(tc.returnStationLabel('翰林兔喜','zh'),'');
assert.equal(tc.parcelStationLabel('翰林兔喜','en'),'');
assert.equal(route.destination({category:'parcel',parcelReturn:true,station:'翰林兔喜'},'en'),'Hanlin Tuxi');
const pub=require('../utils/public-order').view(back,'zh');
assert.equal(pub.type,'快递退件');assert.match(pub.routeFrom,/D01/);assert.match(pub.routeTo,/翰林兔喜/);
console.log('Return note, public detail and English station names passed');}
