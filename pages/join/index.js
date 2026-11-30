const orders=require('../../utils/orders');
const store=require('../../utils/store'),d=require('../../utils/domain'),f=require('../../utils/workflow'),rc=require('../../utils/runner-copy');
Page({
  data:{...require('../../utils/motion').data(),trip:null,remaining:0,minutes:0,open:false},
  onLoad(o={}){this.id=o.id;this.origin=o.origin||'';},
  onShow(){this._inactive=false;if(wx.setNavigationBarTitle)wx.setNavigationBarTitle({title:rc.zh(store.get().language)?'加入行程':'Join a trip'});orders.bind(this);},
  onHide(){this._inactive=true;clearTimeout(this._leaveTimer);this._leaveTimer=null;orders.unbind(this);},
  onUnload(){this._inactive=true;clearTimeout(this._leaveTimer);this._leaveTimer=null;orders.unbind(this);},
  refresh(){
    if(this._inactive||this.taskRedirected||this._leaving)return;
    const s=store.get(),lang=s.language==='en'?'en':'zh',p=s.profile||{},signedIn=!!p.onboarded&&!p.loggedOut;
    this.setData({zh:rc.zh(s.language),names:rc.names(s.language),signedIn});
    if(!this._tripChecked&&!this._checking){
      this._checking=true;
      orders.viewTrip(this.id).then(()=>{
        this._tripChecked=true;
        if(!this._inactive&&!this.taskRedirected&&!this._leaving)this.refresh();
      }).catch(()=>{this._checking=false;});
    }
    const t=(s.publicTrips||[]).find(x=>x.id===this.id)||(s.openTrips||[]).find(x=>x.id===this.id)||s.trips.find(x=>x.id===this.id);
    if(!t){this.setData({trip:null});if(this._tripChecked)this.tripEnded();return;}
    const ended=!!(t.cancelled||t.phase!=='collect'||!(t.joinUntil>Date.now()));
    if((t.category==='other'||t.category==='task'&&t.routeType==='other')){
      if(ended){this.tripEnded();return;}
      this.taskRedirected=true;
      clearTimeout(this._leaveTimer);this._leaveTimer=null;
      wx.redirectTo({url:'/pages/task-post/index?tripId='+encodeURIComponent(t.id),fail:()=>{this.taskRedirected=false;}});
      return;
    }
    const used=typeof t.remaining==='number'?t.capacity-t.remaining:t.requestIds.reduce((n,id)=>n+d.boxes(s.requests.find(r=>r.id===id)),0),tripStationLabel=require('../../utils/trip-stations').full(t,lang);
    this.setData({trip:t,tripStationLabel,remaining:t.capacity-used,minutes:Math.max(0,Math.ceil((t.joinUntil-Date.now())/60000)),open:!ended&&used<t.capacity});
    if(this._tripChecked&&ended)this.tripEnded();
  },
  signIn(){store.update(s=>{s.afterSignIn='/pages/join/index?id='+this.id;});wx.reLaunch({url:'/pages/welcome/index'});},
  // The share card has timed out (or the trip ended): say so and return cleanly without clobbering another page.
  tripEnded(){
    if(this._leaving||this._inactive||this.taskRedirected)return;
    this._leaving=true;
    const zh=rc.zh(store.get().language);
    wx.showToast({title:zh?'这个行程已结束':'This trip has ended',icon:'none'});
    clearTimeout(this._leaveTimer);
    this._leaveTimer=setTimeout(()=>{
      this._leaveTimer=null;
      if(this._inactive||this.taskRedirected)return;
      const stack=typeof getCurrentPages==='function'?(getCurrentPages()||[]):[];
      if(stack.length>1){wx.navigateBack({delta:1,fail:()=>wx.reLaunch({url:'/pages/jobs/index'})});return;}
      wx.reLaunch({url:'/pages/jobs/index'});
    },1200);
  },
  terms(){require('../../utils/nav').navigateTo({url:'/pages/terms/index?id=terms'});},
  privacy(){require('../../utils/nav').navigateTo({url:'/pages/terms/index?id=privacy'});},
  join(e){const t=this.data.trip;if(!this.data.open)return;if(t&&t.isRunner){const zh=rc.zh(store.get().language);wx.showToast({title:zh?'这是你自己的行程，不能加入自己的订单':'This is your own trip. You canʼt add your own order.',icon:'none'});return;}if(t.category==='other'||t.category==='task'&&t.routeType==='other')return require('../../utils/nav').navigateTo({url:'/pages/task-post/index?tripId='+encodeURIComponent(t.id)});require('../../utils/nav').navigateTo({url:(t.category==='takeout'||t.category==='other'&&e&&e.currentTarget.dataset.category==='takeout')?'/pages/takeaway/index?tripId='+t.id:'/pages/create/index?mode=request&category=parcel&tripId='+t.id});},
  jobs(){wx.reLaunch({url:'/pages/jobs/index'});},
  onShareAppMessage(){return{title:'Uniearn · 顺路一起带',path:'/pages/join/index?id='+encodeURIComponent(this.id||'')}}
});
