const orders=require('../../utils/orders'),store=require('../../utils/store'),f=require('../../utils/workflow'),ui=require('../../utils/ui');
function formatMsgTime(ts){
  if(!ts)return '';
  const d=new Date(ts+28800000),now=new Date(Date.now()+28800000);
  const clock=f.clock(ts);
  if(d.getUTCFullYear()===now.getUTCFullYear()&&d.getUTCMonth()===now.getUTCMonth()&&d.getUTCDate()===now.getUTCDate())return clock;
  const mm=String(d.getUTCMonth()+1).padStart(2,'0'),dd=String(d.getUTCDate()).padStart(2,'0');
  return mm+'-'+dd+' '+clock;
}
Page({data:{...require('../../utils/motion').data(),zh:true,topic:'',messages:[],text:'',canSend:false,sending:false,hello:'',error:'',topicOptions:[],showJumpBottom:false},
 onLoad(o={}){if(['order','payment','other','deletion'].includes(o.topic))this.setData({topic:o.topic});this._atBottom=true;this._needInitialScroll=true;this._lastMsgKey='';},
 onShow(){
  const zh=store.get().language!=='en';
  this._atBottom=true;this._needInitialScroll=true;
  this.setData({zh,showJumpBottom:false});
  if(wx.setNavigationBarTitle)wx.setNavigationBarTitle({title:zh?'联系客服':'Support chat'});
  orders.bind(this);
  this.refresh();
  orders.support().then(()=>{if(this.refresh)this.refresh(true);}).catch(()=>{});
  this.startSupportPoll();
 },
 startSupportPoll(){this.stopSupportPoll();this._supportTimer=setInterval(()=>{orders.support().then(()=>{if(this.refresh){this.refresh();}}).catch(()=>{});},5000);},
 stopSupportPoll(){if(this._supportTimer){clearInterval(this._supportTimer);this._supportTimer=null;}if(this._scrollTimer){clearTimeout(this._scrollTimer);this._scrollTimer=null;}},
 onHide(){this.stopSupportPoll();orders.unbind(this);},
 onUnload(){this.stopSupportPoll();orders.unbind(this);},
 scrollToBottom(immediate){
  const run=()=>{
    if(typeof wx.pageScrollTo!=='function')return;
    const duration=immediate?0:160;
    try{
      wx.pageScrollTo({
        selector:'#chat-bottom',
        duration,
        fail:()=>{try{wx.pageScrollTo({scrollTop:999999,duration:0});}catch(_){}}
      });
    }catch(_){
      try{wx.pageScrollTo({scrollTop:999999,duration:0});}catch(__){}
    }
  };
  if(typeof wx.nextTick==='function')wx.nextTick(run);else run();
  clearTimeout(this._scrollTimer);
  this._scrollTimer=setTimeout(run,immediate?120:220);
 },
 onPageScroll(){
  if(typeof wx.createSelectorQuery!=='function')return;
  const now=Date.now();
  if(this._lastCheckScroll&&now-this._lastCheckScroll<120)return;
  this._lastCheckScroll=now;
  try{
    const winH=(wx.getWindowInfo&&wx.getWindowInfo().windowHeight)||(wx.getSystemInfoSync&&wx.getSystemInfoSync().windowHeight)||700;
    wx.createSelectorQuery().in(this).select('#chat-bottom').boundingClientRect(rect=>{
      if(!rect)return;
      const nearBottom=rect.top<=winH+140;
      this._atBottom=nearBottom;
      if(this.data.showJumpBottom===nearBottom)this.setData({showJumpBottom:!nearBottom});
    }).exec();
  }catch(_){}
 },
 onPhotoLoad(){if(this._atBottom)this.scrollToBottom(true);},
 jumpBottom(){this._atBottom=true;this.setData({showJumpBottom:false});this.scrollToBottom(false);},
 refresh(forceScroll){
  const zh=store.get().language!=='en',s=store.get(),tickets=(s.supportTickets||[]).filter(t=>!t.orderId),t=tickets[tickets.length-1];
  const messages=(t&&t.messages||[]).map((m,i)=>({
    ...m,
    id:m.id!=null?String(m.id):('m-'+i+'-'+(m.at||0)),
    photo:m.photo?orders.photoURL(m.photo):'',
    time:formatMsgTime(m.at)
  }));
  const msgKey=messages.length+':'+(messages.length?messages[messages.length-1].id:'');
  const changed=msgKey!==this._lastMsgKey;
  this._lastMsgKey=msgKey;
  this.setData({
    zh,
    hello:zh?'你好，这里是 Uniearn 团队。有什么需要帮助？':'Hi, this is the Uniearn team. How can we help?',
    topicOptions:zh?[{id:'order',label:'订单问题'},{id:'payment',label:'付款或退款'},{id:'other',label:'其他问题'},{id:'deletion',label:'申请删除账户与数据'}]:[{id:'order',label:'Order issue'},{id:'payment',label:'Payment or refund'},{id:'other',label:'Something else'},{id:'deletion',label:'Request account and data deletion'}],
    messages
  },()=>{
    if(messages.length&&(forceScroll||this._needInitialScroll||(changed&&this._atBottom))){
      this._needInitialScroll=false;
      this.scrollToBottom(true);
    }else if(messages.length&&changed&&!this._atBottom){
      this.setData({showJumpBottom:true});
    }
  });
 },
 chooseTopic(e){const id=e.currentTarget.dataset.id;this.setData({topic:this.data.topic===id?'':id});},
 input(e){const text=e.detail.value;this.setData({text,canSend:!!text.trim()});},
 async send(){const text=this.data.text.trim();if(this.data.sending||!text)return;this.setData({sending:true,error:''});try{await orders.act('supportMessage',{text,topic:this.data.topic});this._atBottom=true;this.setData({text:'',canSend:false,showJumpBottom:false});this.refresh(true);}catch(e){this.setData({error:e.message});}finally{this.setData({sending:false});}},
 previewPhoto(e){
  const current=e.currentTarget.dataset.photo;
  if(!current)return;
  const urls=(this.data.messages||[]).map(m=>m.photo).filter(Boolean);
  if(typeof wx.previewImage==='function')wx.previewImage({current,urls:urls.length?urls:[current]});
  else ui.preview(current);
 },
 async sendPhoto(){if(this.data.sending)return;this.setData({sending:true,error:''});try{const path=await ui.photo(['album','camera']);const photo=await orders.upload(path,'cs');await orders.act('supportMessage',{photo,topic:this.data.topic});this._atBottom=true;this.setData({showJumpBottom:false});this.refresh(true);}catch(e){if(!/cancel/i.test(e.errMsg||e.message||''))this.setData({error:e.message||(this.data.zh?'图片发送失败':'Could not send the photo')});}finally{this.setData({sending:false});}}});
