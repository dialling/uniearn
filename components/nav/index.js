Component({
 properties:{active:String,language:{type:String,value:""}},
 data:{showCreateSheet:false,zh:true,dark:false,hasUnread:false},observers:{language(){this.localize();}},lifetimes:{attached(){this.localize();this.unsubscribeUnread=require('../../utils/store').subscribe(()=>this.localize());},detached(){if(this.unsubscribeUnread)this.unsubscribeUnread();}},pageLifetimes:{show(){this.localize();}},
 methods:{localize(){const s=require("../../utils/store").get(),tc=require("../../utils/taicang-campus"),cid=tc.normalizeCampusId(s.profile&&s.profile.campusId,'sip'),sameCampus=r=>tc.normalizeCampusId(r.campusId,'sip')===cid||(r.category==='task'&&r.taskMode==='online'),visibleOrder=r=>!['cancelled','refunded'].includes(r.status);this.setData({fishWaiting:!require('../../utils/merge-mode').enabled&&require('../../utils/checkin').dailyFishWaiting(),zh:s.language!=="en",dark:false,hasUnread:(s.requests||[]).some(r=>sameCampus(r)&&(((r.isMine||r.isRunner)&&visibleOrder(r)&&(Number(r.unread)>0||Number(r.supportUnread)>0))||(r.offeredTripId&&r.status==='waiting'&&!r.runnerId&&(s.trips||[]).some(t=>t.id===r.offeredTripId&&(t.isRunner||t.runnerAccountId===(s.profile||{}).accountId)))))});},
  go(e){const key=e.currentTarget.dataset.key;if(key==='create'){this.setData({showCreateSheet:true});return;}if(!['jobs','requests','rewards','profile'].includes(key)||key===(this.properties&&this.properties.active||this.data.active))return;require('../../utils/nav').reLaunch({url:'/pages/'+key+'/index',fail:()=>wx.showToast({title:this.data.zh?'页面切换失败，请重试':'Could not switch pages. Try again.',icon:'none'})});},
  closeCreateSheet(){this.setData({showCreateSheet:false});},
  stopSheetTap(){},
  create(e){const {mode}=e.currentTarget.dataset;this.setData({showCreateSheet:false});require('../../utils/nav').navigateTo({url:mode==='trip'?'/pages/trip-start/index?category=takeout':mode==='task'?'/pages/task-post/index':'/pages/takeaway/index'});},
  comingSoon(){wx.showToast({title:'Coming soon',icon:'none'});}
 }
});
