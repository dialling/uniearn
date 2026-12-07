const assert=require('node:assert/strict');
const {harness}=require('./helpers/order-cloud');
let definition;const notices=[],posted=[];
global.Page=x=>definition=x;
global.wx={showActionSheet:o=>o.success({tapIndex:0}),getStorageSync:()=>null,setStorageSync(){},showToast:o=>notices.push(o.title),redirectTo(){}};
const store=require('../utils/store'),routes=require('../utils/saved-routes').forService('parcel');
const orders=require('../utils/orders'),flow=require('../utils/workflow');
const lockers=require('../utils/takeaway-lockers');
const features=require('../utils/feature-flags');
assert.equal(features.lobbyDelivery,false,'lobby delivery stays off in the shipped mini program');
features.lobbyDelivery=true; // Keep the retained feature covered while it is not shipped.
const recipient={name:'My dorm',destinationType:'dorm',dorm:'D01',room:'201',owner:'Student',phone:'13800138000'};
function page(options={}){
 delete require.cache[require.resolve('../pages/takeaway/index')];
 require('../pages/takeaway/index');
 const p={...definition,data:structuredClone(definition.data),setData(x){Object.assign(this.data,x);}};
 p.onLoad(options);return p;
}
const change=value=>({detail:{value}});

(async()=>{
 store.reset();store.update(s=>{s.profile={...s.profile,accountId:'customer',name:'Student',phone:recipient.phone,onboarded:true};});
 routes.save(recipient);
 const p=page();
 const campusLockers=[
  '西交利物浦南校区人文社科HS栋门口美团外卖柜','西交利物浦南校区DB栋设计楼门口美团外卖柜','西交利物浦南校区BS栋商学院东1号门美团外卖柜','西交利物浦南校区IR楼国际科研中心门口美团外卖柜','西交利物浦南校区AS楼影视艺术学院门口美团外卖柜',
  '西交利物浦北校区数学楼西门绿化带处美团外卖柜','西交利物浦北校区工科楼EB栋门口美团外卖柜','西交利物浦大学基础楼门口美团外卖柜','西交利物浦北校区中心楼东侧花坛台阶处美团外卖柜','西交利物浦北校区中心楼南门入口处美团外卖柜'
 ];
 assert.deepEqual(p.data.lockerOptions.map(x=>x.value),[
  '丰食汇KFC外卖柜','文缘夜市门口外卖柜','文星东南门口外卖点（翰林妈妈驿站对面）','文星水果店门口外卖点',...campusLockers,''
 ]);
 assert.equal(p.data.lockerReady,false,'no locker is silently selected');
 assert.equal(p.data.lobbyPickupAllowed,false);p.toggleLobbyPickup();assert.equal(p.data.lobbyPickupAllowed,true,'lobby delivery option toggles like the soup option');
 const remembered=page();assert.equal(remembered.data.lobbyPickupAllowed,true,'the previous lobby choice is remembered for the next order');
 orders.upload=async()=>'';
 orders.act=async(action,args)=>{posted.push(args.data);return{id:'posted-locker'};};
 await p.post();assert.equal(posted.length,0,'a pickup location is required');
 p.pickLocker(change(0));assert.equal(p.data.pickupPoint,'丰食汇KFC外卖柜');
 p.applyRoute({...recipient,dorm:'A01'});
 assert.equal(p.data.pickupPoint,'丰食汇KFC外卖柜','Wenxing and Wenyuan share the same choices');
 p.pickLocker(change(p.data.lockerOptions.length-1));assert.equal(p.data.lockerCustom,true);assert.equal(p.data.lockerReady,false);
 p.customLocker(change('   '));assert.equal(p.data.lockerReady,false);
 p.customLocker(change('  文星另一处外卖柜  '));assert.equal(p.data.pickupPoint,'文星另一处外卖柜');
 p.applyRoute({...recipient,dorm:'C01'});
 assert.deepEqual(p.data.lockerOptions.map(x=>x.value),['文萃北门外卖柜','文萃西门两个外卖柜',...campusLockers,'']);
 assert.equal(p.data.pickupPoint,'','switching to a different area clears the previous pickup');
 assert.equal(p.data.lockerCustomText,'');
 p.pickLocker(change(1));assert.equal(p.data.pickupPoint,'文萃西门两个外卖柜');
 p.applyRoute({...recipient,dorm:'B01'});
 assert.equal(p.data.lockerManual,true);assert.equal(p.data.lockerOptions.length,0);
 assert.equal(p.data.lockerReady,false);
 p.customLocker(change('  文荟自填外卖柜  '));p.setData({note:'放门口'});
 await p.post();assert.equal(posted.at(-1).pickupPoint,'文荟自填外卖柜');
 assert.equal(posted.at(-1).lobbyPickupAllowed,true,'lobby pickup choice is included in the post');
 assert.equal(posted.at(-1).phone,recipient.phone,'recipient contact phone is retained');
 assert.equal(posted.at(-1).pickupCode,'','locker location is not stored as a phone or meal code');
 p.applyRoute(recipient);p.pickLocker(change(0));
 store.update(s=>{s.language='en';});p.lang();
 assert.equal(p.data.lockerOptions[0].label,'Fengshihui KFC takeaway locker');
 assert.equal(p.data.pickupPoint,'丰食汇KFC外卖柜','language changes do not change the selected location');
 await p.post();const payload=posted.at(-1);
 const h=harness();
 const created=await h.call('customer','create',{data:payload});assert.equal(created.ok,true,created.error);
 const id=created.value.id;
 const own=created.snapshot.requests.find(x=>x.id===id);assert.equal(own.pickupPoint,payload.pickupPoint);
 assert.equal(own.lobbyPickupAllowed,false,'the server keeps lobby delivery for parcels only');
 const customCreated=await h.call('customer','create',{data:{...payload,pickupPoint:'自填外卖柜位置'}});assert.equal(customCreated.ok,true,customCreated.error);
 const publicView=(await h.call('stranger','sync')).snapshot;
 assert.equal(publicView.requests.find(x=>x.id===id).pickupPoint,payload.pickupPoint,'locker is public before acceptance');
 assert.equal(publicView.publicJobs.find(x=>x.id===id).pickupPoint,payload.pickupPoint,'public hall data includes the locker');
 assert.equal(publicView.publicJobs.find(x=>x.id===id).lobbyPickupAllowed,false,'takeaway orders never show lobby delivery in the hall');
 assert.equal(publicView.publicJobs.find(x=>x.id===customCreated.value.id).pickupPoint,'自填外卖柜位置','manual pickup locations are also public');
 assert.equal(JSON.stringify(publicView).includes(recipient.phone),false,'contact phone stays private');
 assert.equal(publicView.requests.find(x=>x.id===id).pickupCode,undefined,'pickup codes stay private');
 store.update(s=>{s.profile.campusId='sip';s.requests=publicView.requests;s.publicJobs=publicView.publicJobs;});
 delete require.cache[require.resolve('../pages/jobs/index')];require('../pages/jobs/index');
 const board={...definition,data:structuredClone(definition.data),setData(x){Object.assign(this.data,x);}};board.refresh();
 const lockerCard=board.data.cards.find(c=>c.ids.includes(id)),customCard=board.data.cards.find(c=>c.ids.includes(customCreated.value.id));
 assert.notEqual(lockerCard.key,customCard.key,'same-route orders have independent cards');
 assert.equal(lockerCard.pickupPointDisplay,'Fengshihui KFC takeaway locker');
 assert.equal(customCard.pickupPointDisplay,'自填外卖柜位置');
 assert.equal(lockerCard.items[0].pickupPointDisplay,'Fengshihui KFC takeaway locker');
 delete require.cache[require.resolve('../pages/public-job/index')];require('../pages/public-job/index');
 const progress={...definition,data:structuredClone(definition.data),setData(x){Object.assign(this.data,x);}};progress.onLoad({id});progress.refresh();
 assert.equal(progress.data.job.pickupPointDisplay,'Fengshihui KFC takeaway locker');
 const accepted=await h.call('runner','accept',{ids:[id]});assert.equal(accepted.ok,true,accepted.error);
 const runnerOrder=accepted.snapshot.requests.find(x=>x.id===id);
 assert.equal(runnerOrder.pickupPoint,payload.pickupPoint);
 assert.equal(flow.view(runnerOrder,'en').pickupPointDisplay,'Fengshihui KFC takeaway locker');
 store.update(s=>{s.requests=[{...own,lobbyPickupAllowed:true}];s.publicJobs=[];});
 const repeat=page({repeat:id});assert.equal(repeat.data.pickupPoint,payload.pickupPoint,'repeat orders restore the selected locker');assert.equal(repeat.data.lobbyPickupAllowed,true,'repeat orders restore the lobby choice');
 p.applyRoute({...recipient,dorm:'B01'});
 p.setNight({currentTarget:{dataset:{night:'1'}}});p.setData({mealCode:'A23',shop:'Night stall'});
 await p.post();assert.equal(posted.at(-1).night,true);assert.equal(posted.at(-1).pickupCode,'A23');assert.equal(posted.at(-1).pickupPoint,'');assert.equal(posted.at(-1).lobbyPickupAllowed,true,'the lobby delivery option remains available for every takeaway order');
 // The release must ignore remembered choices, repeat orders and stale page values.
 features.lobbyDelivery=false;
 const disabled=page({repeat:id});
 assert.equal(disabled.data.lobbyDeliveryEnabled,false);
 assert.equal(disabled.data.lobbyPickupAllowed,false,'repeat cannot restore the disabled option');
 disabled.toggleLobbyPickup();assert.equal(disabled.data.lobbyPickupAllowed,false);
 const fresh=page();assert.equal(fresh.data.lobbyPickupAllowed,false,'remembered true choice stays inactive');
 fresh.pickLocker(change(0));fresh.setData({lobbyPickupAllowed:true,note:'尾号8000'});await fresh.post();
 assert.equal(posted.at(-1).lobbyPickupAllowed,false,'even stale true values are not submitted');
 store.update(s=>{s.publicJobs=publicView.publicJobs;s.requests=[];});board.refresh();
 assert.ok(board.data.cards.length>0);assert.ok(board.data.cards.every(c=>c.lobbyPickupAllowed===false),'old orders cannot display the disabled hall feature');
 const fs=require('node:fs'),xml=fs.readFileSync(require.resolve('../pages/takeaway/index.wxml'),'utf8');
 assert.ok(xml.includes('wx:if="{{lobbyDeliveryEnabled}}" class="lobby-pickup-option"'),'entry is hidden behind the release flag');
 assert.equal(lockers.options({dorm:'Unknown dorm'}).manual,true,'unknown areas support manual entry');
 console.log('Takeaway lockers: dorm-specific choices, manual entry, area changes, bilingual labels, repeat orders, public hall/progress visibility and private contacts passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
