const routes=require('./saved-routes').forService('parcel'),campus=require('./campus'),tc=require('./taicang-campus'),store=require('./store'),ui=require('./ui');
const blank=()=>({id:'',name:'',destinationType:'dorm',owner:'',dormGender:'',recipientGender:'',phone:'',area:-1,building:-1,customDorm:'',room:'',deliveryAddress:''});
function activeAreas(){return tc.isTaicang()?(tc.AREAS||[]):campus.AREAS;}
function activeBuildings(){return tc.isTaicang()?tc.buildings():campus.buildings();}
function automaticContact(profile={},fallback={}){
 const verification=profile.verification||{},owner=String(profile.name&&profile.name!=='Student'?profile.name:verification.studentName||fallback.owner||'').trim();
 const phone=String(require('./my-phone').get()||verification.phone||fallback.phone||'').replace(/\s/g,''),fallbackGender=fallback.destinationType==='place'?fallback.recipientGender:fallback.dormGender;
 const gender=['male','female'].includes(verification.gender)?verification.gender:['male','female'].includes(fallbackGender)?fallbackGender:'';
 return {owner,phone,gender};
}
// Add and edit have separate pages, sharing field handling and persistence.
module.exports=function addressForm(editing=false){return {
 data:{zh:true,editing,orderMode:false,form:blank(),phoneText:'',areaLabels:[],buildings:[],buildingLabels:[],saving:false},
 onLoad(o={}){
  this.channel=this.getOpenerEventChannel&&this.getOpenerEventChannel();this.orderMode=o.mode==='order';this.setData({orderMode:this.orderMode});const p=store.get().profile,first=routes.list()[0]||null;this.autoContact=automaticContact(p,first||{});
  if(this.orderMode){const contact=this.autoContact;this.setData({'form.owner':contact.owner,'form.phone':contact.phone,'form.dormGender':contact.gender,phoneText:routes.formatPhone(contact.phone)});if(this.channel&&this.channel.on)this.channel.on('routeDraft',draft=>this.loadDraft(draft));return;}
  if(editing){
   const x=routes.list().find(v=>v.id===o.id);if(!x){ui.toast(store.get().language==='en'?'This address is unavailable':'这个地址已不存在');wx.navigateBack({delta:1});return;}
   const areas=activeAreas(),area=areas.findIndex(a=>(a.buildings||[]).includes(String(x.dorm).toUpperCase()));
   this.setData({form:{...blank(),id:x.id,name:x.name,destinationType:x.destinationType,owner:x.owner,dormGender:x.dormGender,recipientGender:x.recipientGender,phone:x.phone,area,customDorm:areas.length?'':(x.dorm||''),room:x.room,deliveryAddress:x.deliveryAddress},phoneText:routes.formatPhone(x.phone)});this.syncBuildings();this.setData({'form.building':this.data.buildings.indexOf(String(x.dorm).toUpperCase())});
  }else{const place=o.type==='place'||(o.type!=='dorm'&&!!first),contact=this.autoContact;this.previousContact=place?null:first;this.contactAccountId=p.accountId||'local';this.setData({'form.destinationType':place?'place':'dorm','form.owner':contact.owner,'form.phone':contact.phone,'form.recipientGender':place?contact.gender:'','form.dormGender':place?'':contact.gender,phoneText:routes.formatPhone(contact.phone)});}
 },
 loadDraft(x={}){const areas=activeAreas(),destinationType=x.destinationType==='place'?'place':'dorm',code=String(x.dorm||'').toUpperCase(),foundArea=destinationType==='dorm'?areas.findIndex(a=>(a.buildings||[]).includes(code)):-1,area=foundArea>=0?foundArea:(destinationType==='dorm'&&areas.length===1?0:-1),gender=destinationType==='place'?x.recipientGender:x.dormGender;this.setData({form:{...blank(),name:x.name||(destinationType==='place'?'Other':'My dorm'),destinationType,owner:x.owner||'',dormGender:destinationType==='dorm'&&['male','female'].includes(gender)?gender:'',recipientGender:destinationType==='place'&&['male','female'].includes(gender)?gender:'',phone:String(x.phone||'').replace(/\s/g,''),area,customDorm:areas.length?'':(x.dorm||''),room:destinationType==='dorm'?x.room||'':'',deliveryAddress:destinationType==='place'?x.deliveryAddress||'':''},phoneText:routes.formatPhone(x.phone)});this.syncBuildings();if(destinationType==='dorm')this.setData({'form.building':this.data.buildings.indexOf(code)});},
 onReady(){
  const first=this.previousContact;if(this.orderMode||editing||this.data.form.destinationType==='place'||!first||this.contactPrompted)return;this.contactPrompted=true;
  const zh=store.get().language!=='en',gender=first.destinationType==='place'?first.recipientGender:first.dormGender,genderLabel=gender==='male'?(zh?'男':'Male'):gender==='female'?(zh?'女':'Female'):(zh?'未填写':'Not set');
  wx.showModal({title:zh?'使用之前的收件信息？':'Use previous contact details?',content:zh?'姓名：'+first.owner+'\n性别：'+genderLabel+'\n电话：'+routes.formatPhone(first.phone):'Name: '+first.owner+'\nGender: '+genderLabel+'\nPhone: '+routes.formatPhone(first.phone),confirmText:zh?'使用':'Use',cancelText:zh?'自行填写':'New',confirmColor:'#c2410c',success:result=>{
   if(!result.confirm||this.contactClosed||(store.get().profile.accountId||'local')!==this.contactAccountId||!routes.list().some(x=>x.id===first.id))return;
   this.setData({'form.owner':first.owner,'form.phone':first.phone,'form.dormGender':gender||'','form.recipientGender':gender||''});
  }});
 },
 onUnload(){this.contactClosed=true;},
 onShow(){const zh=store.get().language!=='en',areas=activeAreas();const patch={zh,areaLabels:areas.map(a=>zh?a.zh:a.en)};if(areas.length===1&&this.data.form.area<0)patch['form.area']=0;this.setData(patch);if(wx.setNavigationBarTitle)wx.setNavigationBarTitle({title:this.orderMode?(zh?'仅修改本单':'Edit for this order'):editing?(zh?'编辑常用地址':'Edit address'):(this.data.form.destinationType==='place'?(zh?'添加其他地址':'Add another address'):(zh?'新增常用地址':'New address'))});this.syncBuildings();},
 syncBuildings(){const areas=activeAreas(),a=areas[this.data.form.area],b=a?a.buildings:activeBuildings(),lang=this.data.zh?'zh':'en';this.setData({buildings:b,buildingLabels:b.map(x=>campus.buildingLabel(x,lang))});},
 field(e){if(e.currentTarget.dataset.field==='phone')require('./my-phone').remember(e.detail.value);this.setData({['form.'+e.currentTarget.dataset.field]:e.detail.value});},
 chooseType(e){const value=e.currentTarget.dataset.value;if(this.data.saving||!['dorm','place'].includes(value)||value===this.data.form.destinationType)return;const patch={'form.destinationType':value};if(value==='place'&&!editing){patch['form.owner']=this.autoContact.owner;patch['form.phone']=this.autoContact.phone;patch['form.recipientGender']=this.autoContact.gender;patch.phoneText=routes.formatPhone(this.autoContact.phone);}this.setData(patch);},
 chooseGender(e){const value=e.currentTarget.dataset.value;if(['male','female'].includes(value))this.setData({[this.data.form.destinationType==='place'?'form.recipientGender':'form.dormGender']:value});},
 area(e){this.setData({'form.area':Number(e.detail.value),'form.building':-1});this.syncBuildings();},
 building(e){const areas=activeAreas(),code=this.data.buildings[Number(e.detail.value)],area=areas.findIndex(a=>(a.buildings||[]).indexOf(code)>=0);if(area!==this.data.form.area){this.setData({'form.area':area});this.syncBuildings();}this.setData({'form.building':this.data.buildings.indexOf(code)});},
 async save(){if(this.data.saving)return;const f=this.data.form,zh=this.data.zh,place=f.destinationType==='place',areas=activeAreas(),dorm=areas.length?this.data.buildings[f.building]:String(f.customDorm||'').trim(),location=String(f.deliveryAddress||'').trim(),routeName=String(f.name||'').trim();
  const err=place&&!routeName?(zh?'请填写地址名称':'Add an address name'):!String(f.owner).trim()?(zh?'请填写收件人姓名':'Enter the recipient name'):!routes.validPhone(f.phone)?(zh?'请填写正确的 11 位手机号':'Enter a valid 11-digit phone number'):!['male','female'].includes(place?f.recipientGender:f.dormGender)?(zh?'请选择性别':'Choose a gender'):place?(!location?(zh?'请填写具体地点':'Enter the exact location'):location.length>500?(zh?'具体地点请控制在 500 字以内':'Keep the location under 500 characters'):''):!dorm?(zh?(areas.length?'请选择宿舍区和楼栋':'请填写宿舍楼'):(areas.length?'Choose your area and building':'Enter your dorm building')):!String(f.room).trim()?(zh?'请填写房间号':'Add a room number'):'';
  /* 2026-12-07 (user): an address canʼt be saved without its gender (menʼs / womenʼs dorms, or the recipientʼs gender for another place),
     so every order from it carries the dorm type the Jobs hall shows */
  const genderErr=err?'':place?(['male','female'].includes(f.recipientGender)?'':(zh?'请选择性别':'Choose a gender')):(['male','female'].includes(f.dormGender)?'':(zh?'请选择男寝或女寝':'Choose menʼs or womenʼs dorms'));
  if(genderErr)return ui.toast(genderErr);
  if(err)return ui.toast(err);this.setData({saving:true});
  try{const old=!this.orderMode&&f.id&&routes.list().find(x=>x.id===f.id),areaObj=tc.isTaicang()?tc.areaOfBuilding(dorm):campus.areaOfBuilding(dorm),roomText=place?'':String(f.room).trim(),derivedFloor=place?0:(campus.floorOfRoom(roomText)||(old&&old.dorm===dorm&&old.room===roomText?old.floor:0)),value={...(old||{}),id:this.orderMode?'':f.id,campusId:tc.currentCampus(),name:place?routeName:old&&old.destinationType===f.destinationType?old.name:'My dorm',destinationType:f.destinationType,owner:String(f.owner).trim(),dormGender:place?'':f.dormGender,recipientGender:place?f.recipientGender:'',phone:f.phone,dorm:place?'':dorm,area:place?'':(areaObj||{}).id||'',floor:derivedFloor,room:roomText,deliveryAddress:place?location:'',dropMode:place?'meet':old?old.dropMode:'door'},r=this.orderMode?routes.normalize(value):routes.save(value);
   if(this.channel&&this.channel.emit)this.channel.emit('routeApplied',r);if(wx.vibrateShort)wx.vibrateShort({type:'light'});wx.navigateBack({delta:1});
  }catch(e){ui.toast(e);}finally{this.setData({saving:false});}},
};};
