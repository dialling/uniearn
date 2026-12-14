const store=require('../../utils/store'),account=require('../../utils/account'),d=require('../../utils/domain');
function formError(f,zh){
 if(String(f.realName||'').trim().length<2)return zh?'请填写真实姓名。':'Enter your real name.';
 if(!['male','female'].includes(f.gender))return zh?'请选择性别。':'Choose your gender.';
 if(!/^1\d{10}$/.test(String(f.phone||'').replace(/\s/g,'')))return zh?'请填写 11 位手机号。':'Enter an 11-digit mobile number.';
 // 与服务端保持一致：6–12 位数字（8 位学号也能提交）
 if(!/^\d{6,12}$/.test(String(f.studentId||'').replace(/\s/g,'')))return zh?'请填写正确的学号（6–12 位数字）。':'Enter your student ID (6–12 digits).';
 return '';
}
// 2026-12-14 (user): after sign-up, go back to the page the user came from (job hall, a job, Me), not always Start a trip
function cameFrom(){const s=typeof getCurrentPages==='function'?getCurrentPages()||[]:[],p=s[s.length-2],route=String(p&&p.route||'').replace(/^\//,'');return /^pages\/(welcome|student-check|campus)\//.test(route)?'':route;}
const backLabels={'pages/jobs/index':['回到接单大厅','Back to the job hall'],'pages/job/index':['回到这个任务','Back to the job'],'pages/profile/index':['回到「我的」','Back to Me']};
const rulesEn=[{title:'Keep details private',body:'Names, rooms, phone numbers and pickup codes are only for the job. Never save or share them.'},{title:'Check the phone number on every bag',body:'Match the phone number before collecting. Report any mismatch.'},{title:'Check the seal sticker',body:'Report a broken seal before pickup and show the seal in your delivery photo.'},{title:'Cancel early, or with a reason',body:'Late personal cancellations add a mark. Missing food can be reported without waiting.'}];
const rulesZh=[{title:'保护个人信息',body:'姓名、房间号、手机号和取件码只用于本次任务，不要保存或分享。'},{title:'核对每个袋子上的手机号',body:'取件前核对手机号，发现不符请及时反馈。'},{title:'检查封签',body:'取件前发现封签破损请先反馈，并在送达照片中拍到封签。'},{title:'尽早取消，或说明原因',body:'临时因个人原因取消会被记录一次。找不到外卖可直接反馈，无需等待。'}];
Page({
 data:{backLabel:'',...require('../../utils/motion').data(),zh:true,form:{realName:'',gender:'',phone:'',studentId:''},ruleChecks:rulesEn.map(()=>false),ruleCount:0,rules:rulesEn,stage:'apply',busy:false,error:'',verificationStatus:'unverified',reason:'',checkedAt:'',submittedAt:'',studentName:'',accountId:'',last4:'',level:'New',limit:10,remaining:15,progress:0,suggestion:null},
 async onShow(){if(!this.data.form.phone){const ph=require('../../utils/my-phone').get();if(ph)this.setData({'form.phone':ph});}if(this.data.busy)return;const zh=store.get().language!=='en';this.setData({busy:true,error:'',zh,rules:zh?rulesZh:rulesEn});try{const r=await account.call('status');this.apply(r.account);}catch(e){this.setData({error:require('../../utils/server-messages').message(e,this.data.zh)});}finally{this.setData({busy:false});}},
 apply(a){const zh=this.data.zh,v=a.verification,p=store.get().profile,rank=require('../../utils/runner-level').level(p),limit=d.limit(p),waiting=store.get().requests.filter(r=>r.status==='waiting'&&r.reward<=limit);const suggestion=waiting[0];const rulesAccepted=a.runnerRulesAccepted||!!store.get().runnerRulesPending;
if(v.status==='verified'&&!a.runnerRulesAccepted&&store.get().runnerRulesPending){account.call('agreeRules',{accepted:true}).then(r=>{store.update(s=>{s.runnerRulesPending=false;});this.apply(r.account);}).catch(()=>{});}
const stage=!a.profile&&!a.hasProfile?'profile':this._submitApplication?'rules':v.status==='verified'?(rulesAccepted?'success':'rules'):v.status==='pending'?(rulesAccepted?'pending':'rules'):v.status==='rejected'?'rejected':'apply';/* 2026-11-26: came from Start a trip and is now an approved runner -> back to Start a trip */if(stage!=='success')this._signingUp=true;else if(!this._wentNext&&(this.fromTrip||this.origin&&this._signingUp)){this._wentNext=true;clearTimeout(this._nextTimer);this._nextTimer=setTimeout(()=>this.fromTrip?wx.redirectTo({url:this.next}):this.goBack(),this.fromTrip?700:1500);}const form=this.data.form;this.setData({stage,verificationStatus:v.status,studentName:v.studentName||'',reason:v.reason||'',accountId:a.id,last4:v.studentLast4||'',checkedAt:require('../../utils/china-time').dateTime(v.checkedAt),submittedAt:require('../../utils/china-time').dateTime(v.submittedAt),form:{realName:form.realName||v.studentName||(a.profile&&a.profile.name)||'',gender:form.gender||v.gender||'',phone:form.phone||v.phone||(a.profile&&a.profile.phone)||'',studentId:form.studentId},level:rank.name,limit:Number.isFinite(limit)?limit:'No limit',remaining:rank.remaining,progress:rank.progress,suggestion:suggestion?{id:suggestion.id,boxes:d.boxes(suggestion),dorm:suggestion.dorm,station:suggestion.station,pickupLabel:require('../../utils/route-label').pickup(suggestion,zh?'zh':'en'),destinationLabel:require('../../utils/route-label').destination(suggestion,zh?'zh':'en'),reward:suggestion.reward.toFixed(2)}:null});},
 onLoad(o={}){this.next=o.next?decodeURIComponent(o.next):'/pages/trip-start/index';/* 2026-11-26: sent here by Start a trip */this.fromTrip=!!o.next&&this.next.startsWith('/pages/trip-start/');this.origin=cameFrom();const label=backLabels[this.origin||'pages/jobs/index'];this.setData({backLabel:label?label[store.get().language==='en'?1:0]:store.get().language==='en'?'Back':'返回'});},
 onHide(){clearTimeout(this._nextTimer);},onUnload(){clearTimeout(this._nextTimer);},
 goBack(){clearTimeout(this._nextTimer);if(this.origin)wx.navigateBack({delta:1,fail:()=>this.jobs()});else this.jobs();},
 field(e){if(e.currentTarget.dataset.field==='phone')require('../../utils/my-phone').remember(e.detail.value);this.setData({['form.'+e.currentTarget.dataset.field]:e.detail.value});},
 chooseGender(e){this.setData({'form.gender':e.currentTarget.dataset.gender});},
 async submit(){if(this.data.busy)return;const error=formError(this.data.form,this.data.zh);if(error){this.setData({error});return;}this._submitApplication=true;this.setData({stage:'rules',error:'',ruleChecks:this.data.rules.map(()=>false),ruleCount:0});},
 reapply(){this._submitApplication=false;this.setData({stage:'apply',error:''});},
 // 规则页可以退回第一步，表单内容保留，填错能改
 backToForm(){if(this.data.busy)return;this._submitApplication=false;this.setData({stage:'apply',error:''});},
 rule(e){if(this.data.busy)return;const i=Number(e.currentTarget.dataset.index),checks=this.data.ruleChecks.slice(),count=this.data.rules.length;if(i===-1)checks.fill(this.data.ruleCount!==count);else if(Number.isInteger(i)&&i>=0&&i<count)checks[i]=!checks[i];else return;this.setData({ruleChecks:checks,ruleCount:checks.filter(Boolean).length});},
 async finish(){if(this.data.ruleCount!==this.data.rules.length||this.data.busy)return;this.setData({busy:true,error:''});
let accountState=null,rulesError=null;
try{
 // 2026-11-21: record the rules first. The cloud only accepts an application after the rules are agreed (RULES_REQUIRED),
 // so sending the application first blocked every new runner.
 try{await account.call('agreeRules',{accepted:true});}catch(e){rulesError=e;store.update(s=>{s.runnerRulesPending=true;});}
 if(this._submitApplication){if(rulesError)throw rulesError;accountState=(await account.call('apply',{application:this.data.form})).account;this._submitApplication=false;}
 if(!accountState)accountState=(await account.call('status')).account;
 this.apply(accountState);
 if(rulesError&&accountState&&accountState.verification&&accountState.verification.status==='verified')throw rulesError;
}catch(e){this.setData({error:require('../../utils/server-messages').message(e,this.data.zh)});}finally{this.setData({busy:false});}},startTrip(){/* 2026-11-25: go to Start a trip (keeps a trip-start link with its category if one brought us here) */const url=String(this.next||'').startsWith('/pages/trip-start/')?this.next:'/pages/trip-start/index';wx.reLaunch({url});},
 refresh(){this.onShow();},profile(){require('../../utils/nav').navigateTo({url:'/pages/profile/index'});},jobs(){wx.reLaunch({url:'/pages/jobs/index'});},firstTrip(){if(this.data.suggestion)require('../../utils/nav').navigateTo({url:'/pages/job/index?ids='+this.data.suggestion.id});else this.jobs();},
 support(){const zh=this.data.zh;wx.setClipboardData({data:this.data.accountId,success:()=>wx.showModal({title:zh?'已复制账号编号':'Account reference copied',content:zh?'把这个编号发给 Uniearn 管理员，可加快审核。':'Send this reference to a Uniearn admin to speed up your review.',showCancel:false})});}
});
