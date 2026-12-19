const assert=require('node:assert/strict'),c=require('../utils/campus'),r=require('../utils/saved-routes');
assert.equal(c.buildings().length,37,'5 areas x 37 buildings（文荟新增 B11/B12）');
assert.equal(r.dorms.length,37,'route picker uses the real building list');
assert.equal(r.dorms[0],'D01');
assert.equal(c.areaOfBuilding('A05').zh,'文星');
assert.equal(c.buildingLabel('D01','zh'),'D01');
assert.equal(c.buildingLabel('D01','en'),'D01');
assert.equal(c.buildingLabel('A05','zh'),'A05');
assert.equal(c.maxFloorOf('A05'),20,'A05 has 20 floors');
assert.equal(c.maxFloorOf('D01'),23,'Wenyuan blocks have 23 floors');
assert.equal(c.maxFloorOf('A01'),6,'Wenxing blocks default to 6 floors');
assert.equal(c.floorsOf('A01').length,6);
assert.equal(c.floorOfRoom('1201'),12,'room 1201 sits on floor 12');
assert.equal(c.floorOfRoom('412'),4);
assert.equal(c.floorOfRoom('1134'),11,'4-digit 1134 -> floor 11');
assert.equal(c.floorOfRoom('6099'),6,'Wenxing 6099 -> floor 6');
assert.equal(c.floorOfRoom('5070'),5,'Wenxing 5070 -> floor 5');
assert.equal(c.floorOfRoom('8401'),4,'Wenxing 8401 -> floor 4');
assert.equal(c.floorOfRoom('8219'),2,'Wenxing 8219 -> floor 2');
assert.equal(c.floorOfRoom('6楼6099'),6,'explicit floor prefix wins');
assert.equal(c.floorOfRoom('20楼05'),20,'explicit 20楼05 -> floor 20');
assert.equal(c.floorOfRoom('二楼'),2,'Chinese floor 二楼 -> floor 2');
assert.equal(c.floorOfRoom('502室'),5,'suffix 室 is stripped');
assert.equal(c.floorOfRoom('A03-502A'),5,'building prefix and letter suffix are stripped');
assert.equal(c.floorOfRoom('5F'),5,'5F -> floor 5');
assert.equal(c.floorOfRoom('n/a'),0);
assert.equal(c.highFloor('wenxing',3,'A01'),true,'Wenxing floor 3+ pays the surcharge');
assert.equal(c.highFloor('wenxing',3,'A05'),false,'A05 has a lift, no surcharge');
assert.equal(c.highFloor('wenxing',2,'A01'),false);
assert.equal(c.stationLabel('North gate','zh'),'北门');
assert.equal(c.stationLabel('Wenyuan Cainiao station','zh'),'文缘菜鸟驿站');
assert.equal(r.stationLabel('East gate JD point','en'),'East gate JD point');

// floor surcharge: Wenxing floor 3+ costs +1, A05 (lift) and Wenyuan are free
const d=require('../utils/domain');
const s=d.initial();s.requests=[];
const mk=(extra)=>d.createRequest(s,{category:'takeout',station:'North gate',dorm:'A01',room:'1201',phone:'13800000000',small:1,pricePerBox:3,codes:[''],owner:'A',deadline:'18:00',...extra});
assert.equal(mk({}).reward,4,'Wenxing floor 12 pays +1');
assert.equal(mk({dorm:'A05'}).reward,3,'A05 has a lift');
assert.equal(mk({dorm:'A03',room:'201',floor:2}).reward,3,'floor 2 has no surcharge');
assert.equal(mk({dorm:'A03',room:'201',floor:3}).reward,3,'the room decides the floor; a stale floor cannot add ¥1');
assert.equal(mk({dorm:'A03',room:'301',floor:2}).reward,4,'a 3rd-floor room still pays the surcharge');
assert.equal(mk({dorm:'A03',room:'1134',floor:11}).reward,4,'Wenxing A03 1134 pays +1 and is not blocked by 6-floor default');
assert.equal(mk({dorm:'A03',room:'6099'}).reward,4,'Wenxing A03 6099 derives floor 6 and pays +1');
assert.equal(mk({dorm:'A01',room:'8401'}).reward,4,'Wenxing A01 8401 derives floor 4 and pays +1');
assert.equal(mk({dorm:'A01',room:'8219'}).reward,3,'Wenxing A01 8219 derives floor 2 and pays no surcharge');
assert.equal(mk({dorm:'D01'}).reward,3,'Wenyuan has no surcharge');
assert.throws(()=>mk({dorm:'A01',floor:99}),/floor/i,'nonexistent floor is rejected');
assert.equal(r.validate({destinationType:'dorm',station:'North gate',dorm:'A03',room:'1134',owner:'A',phone:'13800000000'}).floor,11,'saved-routes auto-derives floor 11 for A03 1134');
assert.equal(r.validate({destinationType:'dorm',station:'North gate',dorm:'A03',room:'502室',owner:'A',phone:'13800000000'}).floor,5,'saved-routes auto-derives floor 5 for 502室');
assert.equal(r.validate({destinationType:'dorm',station:'North gate',dorm:'D01',room:'101',floor:23,owner:'A',phone:'13800000000'}).area,'wenyuan');
assert.throws(()=>r.validate({destinationType:'dorm',station:'North gate',dorm:'D01',room:'101',floor:24,owner:'A',phone:'13800000000'}),/floor/i);

// multi-parcel caps: up to 12 items, at most 9 of one size
const s2=d.initial();s2.requests=[];
const parcelBase={category:'parcel',station:'North gate',dorm:'D01',room:'101',phone:'13800000000',owner:'A',deadline:'18:00',tip:0};
const tooMany=Array.from({length:13},(_,i)=>({size:'small',code:'C'+i}));
assert.throws(()=>d.createRequest(s2,{...parcelBase,parcelItems:tooMany}),/12/);
const tenSmall=Array.from({length:10},(_,i)=>({size:'small',code:'D'+i}));
assert.throws(()=>d.createRequest(s2,{...parcelBase,parcelItems:tenSmall}),/9 items/);
const twelve=Array.from({length:12},(_,i)=>({size:i%2?'small':'medium',code:'E'+i}));
assert.equal(d.createRequest(s2,{...parcelBase,parcelItems:twelve}).parcelItems.length,12);

// 1-hour auto-cancel: unaccepted takeout orders expire, parcels do not
const s3=d.initial();s3.requests=[];
const take=(extra)=>d.createRequest(s3,{category:'takeout',station:'North gate',dorm:'D01',room:'101',phone:'13800000000',small:1,codes:[''],pricePerBox:3,owner:'A',deadline:'18:00',...extra});
const stale=take({});stale.createdAt=Date.now()-2*3600000;
const staleParcel=d.createRequest(s3,{category:'parcel',parcelSize:'small',station:'North gate',dorm:'D01',room:'101',phone:'13800000000',small:1,big:0,codes:['C1'],owner:'A',deadline:'18:00',pricePerBox:3});staleParcel.createdAt=Date.now()-2*3600000;
const fresh=take({});
assert.equal(d.sweepExpired(s3),1,'only the stale takeout order expires');
assert.equal(stale.status,'cancelled');assert.equal(stale.cancelReason,'expired');
assert.equal(staleParcel.status,'waiting','parcels are never auto-cancelled');
assert.equal(fresh.status,'waiting');
assert.equal(d.sweepExpired(s3),0,'sweeping twice is a no-op');

// night market orders: adjustable offer, one order, shop name required
const s4=d.initial();s4.requests=[];
const takeBase={category:'takeout',station:'North gate',dorm:'D01',room:'101',phone:'13800000000',small:1,codes:[''],pricePerBox:3,owner:'A',deadline:'18:00'};
assert.throws(()=>d.createRequest(s4,{...takeBase,night:true}),/shop|stall/i,'night orders need a shop name');
const night=d.createRequest(s4,{...takeBase,night:true,shop:'Wang',small:3,pricePerBox:9});
assert.equal(night.reward,9,'night orders use the selected offer once regardless of bags');
assert.equal(night.pricePerBox,9);
assert.equal(night.shop,'Wang');
assert.equal(d.createRequest(s4,{...takeBase}).reward,3,'normal takeout keeps its own price');

// source tiers (mini program 1 server/src/level.js)
const rl=require('../utils/runner-level');
assert.equal(rl.tier(0).zh,'青铜');assert.equal(rl.tier(0).en,'Bronze');
assert.equal(rl.tier(4).next.remain,1);
assert.equal(rl.tier(5).zh,'白银');
assert.equal(rl.tier(20).zh,'黄金');
assert.equal(rl.tier(50).zh,'铂金');
assert.equal(rl.tier(100).zh,'钻石');assert.equal(rl.tier(100).next,null);
for(const [jobs,progress] of [[0,0],[4,80],[5,0],[10,100/3],[20,0],[25,100/6],[50,0],[75,50],[100,100]])assert.ok(Math.abs(rl.level({jobsDone:jobs}).progress-progress)<1e-9,'progress uses the current display tier for '+jobs+' jobs');
console.log('Campus data: 35 real buildings, floors, lift rule and bilingual pickup points passed.');
