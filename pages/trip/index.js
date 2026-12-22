const orders=require('../../utils/orders');
// 2026-11-17: takeaway orders from the same person, same locker, same destination and the same step share one card:
// picked up together, delivered together with one photo. Each order can still be cancelled on its own.
function groupSame(rs){
 const lead={},out=rs.map(r=>({...r,groupIds:null,groupHidden:false}));
 for(const r of out){
  if(r.category!=='takeout'||r.night||!['taken','collected'].includes(r.status))continue;
  const k=[r.ownerId||r.owner,r.pickupPoint,r.destinationType,r.dorm,r.room,r.deliveryAddress,r.status].join('|'),l=lead[k];
  if(!l){lead[k]=r;continue;}
  if(!l.groupIds){l.groupIds=[l.id];l.groupBoxes=Number(l.boxes)||0;l.groupExtraPhones=[];}
  l.groupIds.push(r.id);l.groupBoxes+=Number(r.boxes)||0;
  if(r.phone!==l.phone&&!l.groupExtraPhones.some(x=>x.phone===r.phone))l.groupExtraPhones.push({id:r.id,phone:r.phone,last4:r.phoneLast4});
  if(Array.isArray(r.singlePhoto)&&r.singlePhoto.length)l.singlePhoto=[...new Set((l.singlePhoto||[]).concat(r.singlePhoto))];
  r.groupHidden=true;
 }
 for(const r of out)if(r.groupIds){r.groupLabel=r.groupIds.map(id=>'#'+id).join(' · ');r.groupIdsText=r.groupIds.join(',');}
 return out;
}
const store=require('../../utils/store'),d=require('../../utils/domain'),f=require('../../utils/workflow'),ui=require('../../utils/ui'),rc=require('../../utils/runner-copy'),routeLabel=require('../../utils/route-label'),zh=()=>rc.zh(store.get().language);
// Title of the trip in the current language. Takeaway trips show the locker names; an empty trip falls back to the trip's own stations.
// 2026-11-29: a parcel can be posted with only a screenshot and no typed code. Give each box an empty code so the
// runner still gets one row per box (shown as "See photo") instead of an empty card.
function codesOf(r){const c=Array.isArray(r&&r.codes)?r.codes:[];if(!r||r.category!=='parcel'||c.length)return c;const n=Math.max(1,(Number(r.small)||0)+(Number(r.big)||0));return Array.from({length:n},()=>'');}
function tripStations(t,rs,s){const lang=rc.zh(s.language)?'zh':'en';return (t.category==='takeout'&&routeLabel.group(rs,lang))||require('../../utils/trip-stations').short(t,lang);}
function stationLabel(v){const raw=String(v||'').trim();
  if(raw.startsWith('[')){try{const a=JSON.parse(raw);if(Array.isArray(a)&&a.length)return a.join(rc.zh(store.get().language)?'、' : ', ');}catch(_){}}
  return raw;}
Page({data:{...require('../../utils/motion').data(),trip:null,requests:[],reward:'0.00',advanceTotal:'0.00',payoutTotal:'0.00',receiptBusy:'',boxes:0,cancelling:'',cancellingRequest:null,cancelReason:'',cancelBusy:false,parcelBusy:'',collectingId:'',allCollected:false,deliveryId:'',deliveryPhoto:'',sendingDelivery:false,deliverySubmitted:false,deliveryError:'',sealReporting:'',fullNumbers:{},paid:'0.00',pending:'0.00',joinOpen:false,remaining:0,minutes:0},
 onLoad(o){this.id=o.id;this.failedPickupPhotos=new Set();
  // 允许右上角菜单转发
  try { wx.showShareMenu({ withShareTicket: true, menus: ['shareAppMessage','shareTimeline'] }); } catch (_) {}
 },onShow(){orders.viewTrip(this.id).then(()=>this.refresh()).catch(()=>{});
  if(wx.setNavigationBarTitle)wx.setNavigationBarTitle({title:zh()?'取件与送达':'Pick up & deliver'});orders.bind(this);},onHide(){orders.unbind(this);},onUnload(){orders.unbind(this);},
 refresh(){const s=store.get(),lang=rc.zh(s.language)?'zh':'en';
  const norm=v=>String(v==null?'':v).replace(/[^0-9]/g,'');
  const t=s.trips.find(x=>x.id===this.id)||s.trips.find(x=>norm(x.id)===norm(this.id)&&norm(this.id));
  // 老单没有行程记录时，用订单本身拼一个只读行程，避免整页「无法查看」
  const fallback=()=>{const n=norm(this.id);if(!n)return null;
    const r=(s.requests||[]).find(x=>norm(x.id)===n||norm(x.runnerId)===n);
    if(!r)return null;
    const st=r.status;
    return {id:this.id,campusId:r.campusId,category:r.category,station:r.station||'',dorm:r.dorm||'',
      capacity:1,depart:'Now',requestIds:[r.id],cancelled:st==='cancelled',
      phase:st==='taken'?'collect':st==='collected'?'deliver':'done',createdAt:r.createdAt||Date.now()};
  };const tr=t||fallback();this._trip=tr;if(!tr){this.setData({trip:null,zh:lang==='zh'});return;}const now=Date.now(),rs=tr.requestIds.map(id=>s.requests.find(r=>r.id===id)).filter(Boolean).map(r=>{const view=f.view(r,lang),visible=photos=>photos.filter(url=>typeof url==='string'&&url.trim()&&!(this.failedPickupPhotos&&this.failedPickupPhotos.has(url)));return {...view,riderPhotos:[...new Set(visible(view.riderPhotos))],orderPictures:visible(view.orderPictures),
      // 已送达时展示送达凭证；取件与配送中完整展示顾客上传的所有图片（含外卖放置照与下单图），不再只显示第一张
      singlePhoto:(function(){if(view.photo)return [view.photo];return [...new Set([...visible(view.riderPhotos),...visible(view.orderPictures)])];})(),runnerPoints:require('../../utils/runner-points').quote(s,r),left:d.boxes(r)-r.collected.length,etaChanged:!!r.etaChangedAfterAccept,deliveryBy:f.clock((r.collectedAt||0)+900000),deliveryMinutes:r.collectedAt?Math.ceil(((r.collectedAt||0)+900000-now)/60000):0,freeCancel:r.category==='takeout'&&(r.etaChangedAfterAccept||now<=(r.arrivalAt||0)-900000),freeCancelTime:f.clock((r.arrivalAt||0)-900000),arrivalBadge:String(view.arrivalLabel||'').replace(/^Arrives /,'Food arrives at '),dropLabel:(()=>{const n=String(r.dropNote||'').trim();if(!n)return '';if(lang!=='zh')return n;return n==='At my door'?'送到门口':n==='Meet at the stated location'?'到约定地点当面交给同学':/^Lobby/.test(n)?'送到宿舍楼一楼大厅，同学下楼取':n;})()};}),boxes=rs.reduce((n,r)=>n+r.boxes,0);rs.sort((a,b)=>Number(a.room.replace(/\D/g,''))-Number(b.room.replace(/\D/g,'')));const parcels=rs.flatMap(r=>{const pictures=[...new Set([...(r.orderPictures||[]),r.noticePhoto].filter(url=>typeof url==='string'&&url.trim()&&!(this.failedPickupPhotos&&this.failedPickupPhotos.has(url))))];const notes=[];for(const text of [r.description,r.note,r.dropNote]){const value=String(text||'').trim();if(!value||notes.includes(value)||/^at my door$/i.test(value))continue;notes.push(value);}return codesOf(r).map((code,i)=>({key:r.id+':'+i,id:r.id,index:i,code,unread:Math.max(0,Number(r.unread)||0),pickupPoint:(r.parcelItems||[])[i]?.pickupPoint||r.station,owner:r.owner,phone:r.phone,room:r.room,fragile:!!r.fragile,done:(r.collectedIndices||r.collected.map((_,j)=>j)).includes(i),note:i===0?notes.join('\n'):'',pictures:i===0?pictures:[]}));});const done=rs.filter(r=>['delivered','confirmed'].includes(r.status)).length,rank=require('../../utils/runner-level').level(s.profile),lockerLabel=require('../../utils/takeaway-lockers').label;this.setData({parcelGroups:this.groupParcels(parcels,rs),offers:this.offerViews(s,tr,lang,now),tripNight:tr.category==='takeout'&&rs.length>0&&rs.every(r=>r.night),tripNightBuy:tr.category==='takeout'&&rs.length>0&&rs.every(r=>r.night&&r.nightOrder),tripReturn:tr.category==='parcel'&&rs.length>0&&rs.every(r=>r.parcelReturn),returnFrom:(()=>{const r=rs[0];return r&&r.parcelReturn?routeLabel.pickup(r,lang):'';})(),returnTo:(()=>{const r=rs[0];return r&&r.parcelReturn?routeLabel.destination(r,lang):'';})(),allCollected:rs.length>0&&rs.every(r=>r.status==='collected'),cancellingRequest:rs.find(r=>r.id===this.data.cancelling&&r.status==='taken')||null,zh:lang==='zh',names:rc.names(s.language),tripStationLabel:tripStations(tr,rs,s),parcels,done,progress:rank.progress,level:rank.name,limit:rank.limit===Infinity?(lang==='zh'?'不限':'No limit'):'Balance ¥'+rank.limit,next:rank.remaining,collected:parcels.filter(p=>p.done).length,trip:{...tr,station:stationLabel(tr.station)},requests:groupSame(rs),reward:rs.reduce((n,r)=>n+r.reward+Number(r.runnerBonus||0),0).toFixed(2),advanceTotal:(rs.reduce((n,r)=>n+Math.max(0,Number(r.advanceCents)||0),0)/100).toFixed(2),payoutTotal:(rs.reduce((n,r)=>n+r.reward+Number(r.runnerBonus||0)+Math.max(0,Number(r.advanceCents)||0)/100,0)).toFixed(2),boxes,paid:rs.filter(r=>r.status==='confirmed').reduce((n,r)=>n+r.reward+Number(r.runnerBonus||0)+Math.max(0,Number(r.advanceCents)||0)/100,0).toFixed(2),pending:rs.filter(r=>r.status==='delivered').reduce((n,r)=>n+r.reward+Number(r.runnerBonus||0)+Math.max(0,Number(r.advanceCents)||0)/100,0).toFixed(2),joinOpen:!tr.cancelled&&tr.phase==='collect'&&tr.joinUntil>now,remaining:Math.max(0,tr.capacity-boxes),minutes:Math.max(0,Math.ceil((tr.joinUntil-now)/60000)),jobsDone:s.profile.jobsDone||0,marks:(s.profile.marks||[]).length});},
 groupParcels(parcels,rs){const groups=[],byKey={};(parcels||[]).forEach(b=>{const key=b.id+'|'+b.pickupPoint;let g=byKey[key];if(!g){const r=(rs||[]).find(x=>x.id===b.id)||{};g=byKey[key]={key,id:b.id,pickupPoint:b.pickupPoint,stationText:r.parcelReturn?routeLabel.destination(r,rc.zh(store.get().language)?'zh':'en'):(require('../../utils/taicang-campus').parcelStationLabel(b.pickupPoint,zh()?'zh':'en')||b.pickupPoint),owner:b.owner,phone:b.phone,room:b.room,fragile:b.fragile,unread:b.unread,parcelReturn:!!r.parcelReturn,ownerAvatar:r.ownerAvatar||'',canCancel:r.status==='taken'&&!(r.collected||[]).length,note:'',pictures:[],boxes:[]};groups.push(g);}if(b.note&&!g.note)g.note=b.note;if((b.pictures||[]).length&&!g.pictures.length)g.pictures=b.pictures;g.boxes.push({key:b.key,index:b.index,code:b.code,done:b.done});});groups.forEach(g=>{g.left=g.boxes.filter(x=>!x.done).length;g.done=!g.left;g.first=g.boxes[0].index;});return groups;},
 // "Can't find it" on a card with several codes asks which one.
 missingGroup(e){const {id,station}=e.currentTarget.dataset,g=(this.data.parcelGroups||[]).find(x=>x.id===id&&x.pickupPoint===station);if(!g)return;const left=g.boxes.filter(x=>!x.done);const go=box=>this.missingParcel({currentTarget:{dataset:{id,index:box.index,code:box.code}}});if(left.length===1)return go(left[0]);if(!left.length)return;wx.showActionSheet({itemList:left.map(b=>(this.data.zh?'取件码 ':'Code ')+b.code),success:r=>{const box=left[r.tapIndex];if(box)go(box);}});},
 // Collect every box still waiting in one card, one after another.
 async collectGroup(e){if(this.data.parcelBusy||this.data.cancelBusy)return;const {id,station}=e.currentTarget.dataset;const g=(this.data.parcelGroups||[]).find(x=>x.id===id&&x.pickupPoint===station);if(!g)return;const zhv=this.data.zh;this.setData({parcelBusy:id+':group'});try{for(const box of g.boxes.filter(x=>!x.done)){const r=store.get().requests.find(x=>x.id===id);if(!r||String(codesOf(r)[box.index])!==String(box.code)){ui.toast(zhv?'包裹已变化，请刷新后重试':'Parcels changed. Refresh and try again.');break;}await orders.act('pickup',{id,index:box.index,expectedCodes:codesOf(r).slice()});}}catch(error){ui.toast(error);}finally{this.setData({parcelBusy:''});this.refresh();}},
 // Orders that customers added to this trip wait here until the runner accepts or declines them.
 offerViews(s,t,lang,now){const zh=lang==='zh',lockers=require('../../utils/takeaway-lockers'),d=require('../../utils/domain');return (s.requests||[]).filter(r=>r.offeredTripId===t.id&&r.status==='waiting'&&!r.runnerId).map(r=>{const food=r.category==='takeout',task=r.category==='task',n=task?1:d.boxes(r),left=Math.max(0,Math.ceil(((r.offerExpiresAt||((r.offeredAt||now)+15*60000))-now)/60000));return {id:r.id,task,detail:task?(r.title||''):'',type:task?(zh?'任务':'Task'):food?(r.night?(zh?'夜市代买':'Night market'):(zh?'外卖':'Takeaway')):(zh?'快递':'Parcel'),icon:task?'/assets/icons3d/task.svg':food?'/assets/icons3d/takeout.svg':'/assets/icons3d/parcel.svg',count:task?'':n+' '+(food?(zh?'袋':(n===1?'bag':'bags')):(zh?'件':(n===1?'parcel':'parcels'))),from:task?(r.title||''):food?(r.night?(r.shop||''):lockers.label(r.pickupPoint||r.station,lang)):rc.name(r.station||t.station,lang),to:r.destinationType==='place'?((t.destinationType==='place'&&t.deliveryAddress)||r.placeName||r.deliveryAddress||(zh?'其他地址':'Other address')):(r.dorm||t.dorm),when:food?(r.arrived||(r.arrivalAt&&r.arrivalAt<=now)?(zh?'外卖已到':'Food is there now'):r.arrivalAt?(zh?'预计 ':'Arrives ')+f.clock(r.arrivalAt):''):'',reward:Number(r.reward||0).toFixed(2),left,busy:this.data.offerBusy===r.id};});},
 async offerDecide(e){const {id,decision}=e.currentTarget.dataset;if(!id||this.data.offerBusy)return;const zh=this.data.zh;if(decision==='decline'&&!await (zh?ui.confirm('拒绝这个订单？','订单会留在接单大厅，其他跑手可以接。'):ui.confirm('Decline this order?','It stays on the job board for other runners.')))return;this.setData({offerBusy:id});try{await orders.act('tripOffer',{id,decision,tripId:this.id});ui.toast(decision==='accept'?(zh?'已加入你的行程':'Added to your trip'):(zh?'已退回接单大厅':'Sent to the job board'));}catch(err){ui.toast(err.message||(zh?'操作失败，请重试':'Could not update. Try again.'));}finally{this.setData({offerBusy:''});this.refresh();}},
 report(e){const id=e.currentTarget.dataset.id;if(id)require('../../utils/nav').navigateTo({url:'/pages/order-feedback/index?id='+encodeURIComponent(id)});},chat(e){const id=e.currentTarget.dataset.id;const r=(store.get().requests||[]).find(x=>x.id===id)||{};
  // 自己发布又自己接的单没有对话对象，服务端会按 BAD_PEER 拒绝，先在这里说明
  if(r.isMine&&r.isRunner){require('../../utils/ui').toast(this.data.zh?'这是你自己的订单，不需要给自己发消息':'This is your own order — no one to message');return;}
  require('../../utils/nav').navigateTo({url:'/pages/chat/index?id='+id});},full(e){const id=e.currentTarget.dataset.id;this.setData({fullNumbers:{...this.data.fullNumbers,[id]:!this.data.fullNumbers[id]}});},phone(e){const n=String(e.currentTarget.dataset.phone||'').replace(/\s/g,'');if(!n){wx.showToast({title:this.data.zh?'请通过消息联系对方同学。':'Use Messages to contact the other student.',icon:'none'});return;}wx.makePhoneCall({phoneNumber:n});},previewOrderPhoto(e){ui.preview(e.currentTarget.dataset.photo);},previewRiderPhotos(e){const request=this.data.requests.find(r=>r.id===e.currentTarget.dataset.id),urls=request&&request.riderPhotos||[],index=Number(e.currentTarget.dataset.index);if(urls[index])wx.previewImage({urls,current:urls[index]});},previewRiderPictures(e){return this.previewRiderPhotos(e);},previewPictures(e){const request=this.data.requests.find(r=>r.id===e.currentTarget.dataset.id),urls=request&&request.orderPictures||[],index=Number(e.currentTarget.dataset.index);if(urls[index])wx.previewImage({urls,current:urls[index]});},previewParcelPictures(e){const parcel=this.data.parcels.find(p=>p.id===e.currentTarget.dataset.id&&(p.pictures||[]).length),urls=parcel&&parcel.pictures||[],index=Number(e.currentTarget.dataset.index);if(urls[index])wx.previewImage({urls,current:urls[index]});},
 pickupPhotoError(e){
  const {id,source,photo,index}=e.currentTarget.dataset||{};
  if(source&&!['riderPhotos','orderPictures','singlePhoto'].includes(source))return;
  let target=photo;
  if(!target&&id!==undefined&&index!==undefined){
   const parcel=(this.data.parcels||[]).find(p=>p.id===id&&(p.pictures||[]).length);
   target=parcel&&parcel.pictures[Number(index)];
  }
  if(!target)return;
  if(!this.failedPickupPhotos)this.failedPickupPhotos=new Set();
  this.failedPickupPhotos.add(target);this.refresh();
 },
 async collect(e){if(this.data.parcelBusy||this.data.cancelBusy)return;const {id,index,code}=e.currentTarget.dataset,r=store.get().requests.find(r=>r.id===id);if(!r)return;const parcel=r.category==='parcel'&&index!==undefined,i=Number(index);if(parcel&&code!==undefined&&String(code)!==codesOf(r)[i])return ui.toast(zh()?'包裹已变化，请刷新后重试':'Parcels changed. Refresh and try again.');this.setData({parcelBusy:id+':'+index});try{await orders.act('pickup',{id,...(parcel?{index:i,expectedCodes:codesOf(r).slice()}:{})});}catch(error){ui.toast(error);}finally{this.setData({parcelBusy:''});this.refresh();}},
 async confirmDone(e){const id=e.currentTarget.dataset.id;if(!id||this.data.confirming)return;
  try{this.setData({confirming:true});await orders.act('confirm',{id});await this.refresh();}
  catch(err){require('../../utils/ui').toast(err.message||(this.data.zh?'确认失败':'Could not confirm'));}
  finally{this.setData({confirming:false});} },
 async collectAndDeliver(e){
  if(this.data.collectingId||this.data.cancelBusy)return;
  const id=e.currentTarget.dataset.id,ids=String(e.currentTarget.dataset.ids||id).split(',').filter(Boolean),state=store.get(),trip=state.trips.find(t=>t.id===this.id)||this._trip,request=state.requests.find(r=>r.id===id);
  if(!trip||trip.cancelled||!trip.requestIds.includes(id)||!request||!['taken','collected'].includes(request.status))return this.refresh();
  this.setData({collectingId:id});
  try{
   for(const one of ids){const r=store.get().requests.find(x=>x.id===one);if(r&&r.status==='taken'&&trip.requestIds.includes(one))await orders.act('pickup',{id:one});}
   const current=store.get(),updated=current.trips.find(t=>t.id===this.id);
   // A server trip stays in "collect" until it is closed on the server, even after the last pickup.
   if(updated&&!updated.cancelled&&(updated.phase==='collect'||(updated.serverTrip&&updated.phase!=='done'&&updated.phase!=='ended'))){
    const remaining=updated.requestIds.filter(key=>current.requests.find(r=>r.id===key)?.status!=='collected');
    if(!remaining.length)await orders.act('leave',{id:this.id});
    else ui.toast(zh()?'本单已取件，请先完成其余订单的取件。':'Picked up. Collect the remaining orders before delivery.');
   }
  }catch(error){ui.toast(error);}finally{this.setData({collectingId:''});this.refresh();}
 },
 async missingParcel(e){
 if(this.data.parcelBusy||this.data.cancelBusy)return ui.toast(zh()?'正在处理，请稍候再试':'An operation is in progress. Please try again shortly.');
 const dataset=e.currentTarget.dataset||{},id=dataset.id,i=Number(dataset.index),code=dataset.code;
 const stale=()=>{ui.toast(zh()?'包裹状态已变化，请刷新后重试':'Parcel details changed. Refresh and try again.');this.refresh();};
 const state=store.get(),r=state.requests.find(r=>r.id===id),trip=state.trips.find(t=>t.id===this.id)||this._trip;
 if(!r||r.category!=='parcel'||r.status!=='taken'||!trip||trip.phase!=='collect'||!trip.requestIds.includes(id)||!Array.isArray(codesOf(r))||!Number.isInteger(i)||i<0||i>=codesOf(r).length)return stale();
 const collected=r.collectedIndices||(r.collected||[]).map((_,j)=>j);if(collected.includes(i))return stale();
 if(code!==undefined&&String(code)!==String(codesOf(r)[i]))return stale();
 const expectedCodes=codesOf(r).slice(),parcelCode=codesOf(r)[i]||('#'+(i+1));this.setData({parcelBusy:id+':'+i});
 try{if(!await ui.confirm(zh()?'找不到这件包裹？':'Cannot find this parcel?',zh()?'仅将取件码 '+parcelCode+' 对应的这一件退回接单大厅，其余包裹和已取件记录保留，不记录取消。':'Return only parcel '+parcelCode+' to the job board. Other parcels and collected items stay on this trip. No cancellation mark.'))return;await orders.act('missingParcel',{id,index:i,expectedCodes});ui.toast(zh()?'这件包裹已退回接单大厅':'This parcel was returned to the job board');}
 catch(error){ui.toast(error);await orders.sync().catch(()=>{});}finally{this.setData({parcelBusy:''});this.refresh();}
 },// 2026-11-18: one Cancel button on a grouped card; it asks which order to cancel.
cancelPick(e){const ids=String(e.currentTarget.dataset.ids||e.currentTarget.dataset.id).split(',').filter(Boolean);if(ids.length<2)return this.cancel(e);if(this.data.collectingId||this.data.cancelBusy)return;wx.showActionSheet({itemList:ids.map(id=>(zh()?'取消 #':'Cancel #')+id.toUpperCase()),success:r=>{const id=ids[r.tapIndex];if(id)this.cancel({currentTarget:{dataset:{id}}});}});},cancel(e){if(this.data.collectingId||this.data.cancelBusy)return;const r=this.data.requests.find(r=>r.id===e.currentTarget.dataset.id&&r.status==='taken');if(r)this.setData({cancelling:r.id,cancellingRequest:r,cancelReason:''});},chooseReason(e){this.setData({cancelReason:e.currentTarget.dataset.value});},backCancel(){if(!this.data.cancelBusy)this.setData({cancelling:'',cancellingRequest:null,cancelReason:''});},
 async submitCancel(){
  if(this.data.cancelBusy||this.data.collectingId||!['missing','quantity','personal'].includes(this.data.cancelReason))return;
  const id=this.data.cancelling,reason=this.data.cancelReason,r=store.get().requests.find(x=>x.id===id);
  if(!r||r.status!=='taken')return this.refresh();
  this.setData({cancelBusy:true});
  try{const mark=f.cancelReason(r,reason);if(!await (zh()?ui.confirm('取消这个订单？',mark?'这会记录一次取消，订单将退回接单大厅。':'不会记录取消，订单将退回接单大厅。'):ui.confirm('Cancel this order?',mark?'This adds a cancellation mark. The order returns to the job board.':'No cancellation mark. The order returns to the job board.')))return;await orders.act('runnerCancel',{id,reason});this.setData({cancelling:'',cancellingRequest:null,cancelReason:''});this.refresh();/* The only return was given back: nothing is left to show here, so go to the job board. */if(r.parcelReturn&&(!this.data.trip||this.data.trip.cancelled))wx.reLaunch({url:'/pages/jobs/index',success:()=>wx.showToast({title:zh()?'已取消接单':'Job cancelled',icon:'none'})});}catch(e){ui.toast(e);}finally{this.setData({cancelBusy:false});}
 },
 async photo(e){this.deliveryRefreshPending=false;this.deliveryIds=String(e.currentTarget.dataset.ids||e.currentTarget.dataset.id).split(',').filter(Boolean);this.setData({deliveryId:e.currentTarget.dataset.id,deliveryPhoto:'',sendingDelivery:false,deliverySubmitted:false,deliveryError:''});await this.choosePhoto();},
 removeDeliveryPhoto(){if(this.data.sendingDelivery||this.data.deliverySubmitted)return;this.setData({deliveryPhoto:'',deliveryError:''});},async choosePhoto(){if(this.data.sendingDelivery||this.data.deliverySubmitted)return;try{const deliveryPhoto=await ui.photo(['camera','album']);if(deliveryPhoto)this.setData({deliveryPhoto,sendingDelivery:false,deliverySubmitted:false,deliveryError:''});}catch(e){if(!/cancel/i.test(e.errMsg||''))ui.toast(e);}},
 async broken(e){const id=e.currentTarget.dataset.id,r=store.get().requests.find(x=>x.id===id);if(this.data.sealReporting||!r||r.sealReportedAt)return;if(!await (zh()?ui.confirm('封签已破损？','请在取餐前记录，并在聊天中告知发布人。'):ui.confirm('Seal already broken?','Record it before pickup and let the student know in chat.')))return;this.setData({sealReporting:id});try{await orders.act('sealBroken',{id});this.refresh();}catch(e){ui.toast(e);}finally{this.setData({sealReporting:''});}},
 previewProof(e){const {photo:src,id}=e.currentTarget.dataset||{};if(!src)return;const card=id&&(this.data.requests||[]).find(r=>r.id===id);const urls=card&&Array.isArray(card.singlePhoto)&&card.singlePhoto.includes(src)?card.singlePhoto:[src];wx.previewImage({urls,current:src});},
 async uploadReceipt(e){
  const id=e.currentTarget.dataset.id;
  if(!id||this.data.receiptBusy)return;
  const r=store.get().requests.find(x=>x.id===id);
  const existing=(r&&Array.isArray(r.receiptPhotos)?r.receiptPhotos:[]).slice();
  const left=3-existing.length;
  if(left<=0)return ui.toast(zh()?'最多上传 3 张小票或付款凭证':'Up to 3 receipt photos');
  this.setData({receiptBusy:id});
  try{
   const picked=await ui.photos(['camera','album'],left);
   if(!picked.length)return;
   const uploaded=(await Promise.all(picked.map(p=>orders.upload(p,'proof')))).map(u=>u&&typeof u==='object'?(u.url||u.fileID||''):String(u||'')).filter(Boolean);
   const next=[...new Set(existing.map(u=>String(u||'').replace(/^https?:\/\/[^/]+/i,'')).concat(uploaded))].slice(0,3);
   await orders.act('receiptPhotos',{id,photos:next});
   ui.toast(zh()?'小票/付款凭证已保存':'Receipt saved');
   this.refresh();
  }catch(err){
   if(!/cancel/i.test(String(err&&(err.errMsg||err.message)||'')))ui.toast(err);
  }finally{this.setData({receiptBusy:''});}
 },
 previewReceipt(e){
  const {id,index}=e.currentTarget.dataset||{};
  const card=(this.data.requests||[]).find(r=>r.id===id);
  const urls=(card&&card.receiptPhotos)||[];
  if(urls[Number(index)||0])wx.previewImage({urls,current:urls[Number(index)||0]});
 },
 async removeReceipt(e){
  const {id,index}=e.currentTarget.dataset||{};
  if(!id||this.data.receiptBusy)return;
  const r=store.get().requests.find(x=>x.id===id);
  const existing=(r&&Array.isArray(r.receiptPhotos)?r.receiptPhotos:[]).slice();
  const next=existing.filter((_,i)=>i!==Number(index)).map(u=>String(u||'').replace(/^https?:\/\/[^/]+/i,''));
  this.setData({receiptBusy:id});
  try{await orders.act('receiptPhotos',{id,photos:next});this.refresh();}
  catch(err){ui.toast(err);}
  finally{this.setData({receiptBusy:''});}
 },
 closeDelivery(){if(this.data.sendingDelivery)return;const refresh=!!this.deliveryRefreshPending;this.deliveryRefreshPending=false;this.setData({deliveryId:'',deliveryPhoto:'',sendingDelivery:false,deliverySubmitted:false,deliveryError:''});if(refresh)orders.bind(this);},
 async sendDelivery(){
  if(this.data.sendingDelivery||this.data.deliverySubmitted||!this.data.deliveryPhoto)return;
  const wasBound=!!this._orderRender;if(wasBound)orders.unbind(this);
  this.setData({sendingDelivery:true,deliveryError:''});
  try{
   const photo=await orders.upload(this.data.deliveryPhoto,'proof');
   const ids=this.deliveryIds&&this.deliveryIds.length?this.deliveryIds:[this.data.deliveryId];
   for(const id of ids){const r=store.get().requests.find(x=>x.id===id);if(r&&r.status==='collected')await orders.act('deliver',{id,photo});}
   this.deliveryRefreshPending=wasBound;
   this.setData({sendingDelivery:false,deliverySubmitted:true});
  }catch(e){
   if(wasBound)orders.bind(this);
   this.setData({sendingDelivery:false,deliverySubmitted:false,deliveryError:e.message||String(e)});
   ui.toast(e);
  }
 },
 async leave(){if(this._tripEnding)return;if(!await (zh()?ui.confirm('停止加入并去送达？','只有已取件的订单会进入送达。'):ui.confirm('Close joining and go deliver?','Only collected orders can proceed to delivery.')))return;this._tripEnding=true;try{await orders.act('leave',{id:this.id});this.refresh();}catch(e){ui.toast(e);}finally{this._tripEnding=false;}},
 async endEmpty(){if(this._tripEnding)return;if(!await (zh()?ui.confirm('结束这个空行程？','结束后其他同学将无法加入。'):ui.confirm('End this empty trip?','Nobody else can join after you end it.')))return;this._tripEnding=true;try{await orders.act('endEmpty',{id:this.id});this.refresh();}catch(e){ui.toast(e);}finally{this._tripEnding=false;}},
 joinPreview(){require('../../utils/nav').navigateTo({url:'/pages/join/index?id='+this.id});},
 onShareAppMessage(){const t=this.data.trip,lang=store.get().language,station=t&&t.category==='takeout'?require('../../utils/takeaway-lockers').label(t.station,lang):t?rc.name(t.station,lang):'',night=!!(this.data.tripNight||(t&&t.category==='takeout'&&(this.data.requests||[]).length&&(this.data.requests||[]).every(r=>r.night))),kind=t&&(t.category==='other'||t.category==='task'&&t.routeType==='other')?(zh()?'物品':'items'):t&&t.category==='takeout'?(night?(zh()?'夜市':'Night market'):(zh()?'外卖':'takeaway')):(zh()?'快递':'parcel');return{title:zh()?(t?station+' → '+(t.destinationType==='place'?(t.deliveryAddress||t.dorm):require('../../utils/trip-dorms').label(t,lang)):'Uniearn 行程')+' · 加入你的'+kind:(t?station+' → '+(t.destinationType==='place'?(t.deliveryAddress||t.dorm):require('../../utils/trip-dorms').label(t,lang)):'Uniearn trip')+' · add your '+kind,path:(t&&(t.category==='other'||t.category==='task'&&t.routeType==='other')?'/pages/task-post/index?tripId=':'/pages/join/index?id=')+encodeURIComponent(this.id)};},
 request(e){const r=store.get().requests.find(r=>r.id===e.currentTarget.dataset.id);require('../../utils/nav').navigateTo({url:(r&&r.category==='task'?'/pages/task/index?id=':'/pages/request/index?id=')+e.currentTarget.dataset.id});},reset(){wx.reLaunch({url:'/pages/jobs/index'});}
});
