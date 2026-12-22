const orders = require('../../utils/orders');
function measure(page){try{if(wx.nextTick)wx.nextTick(()=>require('../../utils/analytics').observe(page));}catch(_){}}
const store = require('../../utils/store');
const ui = require('../../utils/ui');

const goldenWeek = {
  id: 'golden2026', bannerLabel: 'EVENT · 1–7 OCT',
  headline: 'Golden Week on campus: free delivery every evening, 18:00–20:00',
  blurb: 'Staying at XJTLU for the holiday? One free delivery a day in the evening window. Runners still get their full fee.'
};
const goldenWeekZh = {
  ...goldenWeek, bannerLabel: '活动 · 10月1日–7日',
  headline: '国庆校园福利：每晚 18:00–20:00 免费配送',
  blurb: '假期留在西浦？每天晚间时段可享一次免费配送，跑手的赏金照常全额发放。'
};
function couponDate(value,zh){
  const date=new Date(value);
  if(!Number.isFinite(date.getTime()))return '';
  if(zh)return (date.getUTCMonth()+1)+'月'+date.getUTCDate()+'日 周'+'日一二三四五六'[date.getUTCDay()];
  const days=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  const months=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  return days[date.getUTCDay()]+' '+date.getUTCDate()+' '+months[date.getUTCMonth()];
}
function shortDate(ts,zh){const d=new Date(ts+28800000);return zh?(d.getUTCMonth()+1)+'月'+d.getUTCDate()+'日':['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][d.getUTCMonth()]+' '+d.getUTCDate();}
function validity(c,zh){if(!c.issuedAt||!c.expiresAt)return '';return (zh?'有效期 ':'Valid ')+shortDate(c.issuedAt,zh)+' – '+shortDate(c.expiresAt-1,zh)+(c.stored?(zh?' · 余额 ¥':' · Balance ¥')+Number(c.balance||0).toFixed(2)+(zh?'':' left'):'');}
const examples = [
  {id: 'example-free', face: 'FREE', sub: 'delivery', title: 'Free delivery', description: 'Up to ¥8 off the delivery fee · takeaway or parcels', endLabel: 'after registration'},
  {id: 'example-two', face: '¥2', sub: 'off', title: '¥2 off any order', description: 'For your next order of any size', endLabel: 'after registration'}
];
const examplesZh = [
  {id: 'example-free', face: '免费', sub: '配送', title: '免费配送', description: '最高减免 ¥8 配送费 · 外卖或快递均可', endLabel: '注册后'},
  {id: 'example-two', face: '¥2', sub: '立减', title: '任意订单立减 ¥2', description: '下一笔订单可用，不限大小', endLabel: '注册后'}
];

const newsApi = require('../../utils/news');
function readCachedBanner(zh) {
  return newsApi.readCachedBanner(zh);
}
function writeCachedBanner(banner) {
  newsApi.writeCachedBanner(banner);
}
function sameBanner(a, b) {
  if (!a && !b) return true;
  if (!a || !b) return false;
  return a.imageURL === b.imageURL && (a.localURL || '') === (b.localURL || '') && a.updatedAt === b.updatedAt && a.title === b.title;
}

Page({
  data: {...require('../../utils/motion').data(),screen:'home',activeOffers:[],latestOffer:null,selectedNews:null,heroBanner:null,bannerConfigured:false,roadshow:null,showCampusNotices:false,coupons: [], campaigns: [], weekly: {segments: []}, news: [], ready: 0, toCollect: 0, examples, registered: false, zh: false},
  onShow() {
    const zh = store.get().language !== 'en';
    const cachedBanner = readCachedBanner(zh);
    this.setData({zh, examples: zh ? examplesZh : examples, heroBanner: cachedBanner, roadshow: null});
    require('../../utils/appearance').apply(this);
    if(wx.setNavigationBarTitle)wx.setNavigationBarTitle({title:zh?'动态':'News'});
    orders.bind(this);
    if(this.stopNews)this.stopNews();
    this.setData({newsLoading:true,newsError:''});
    this.stopNews=newsApi.subscribe((news,meta={})=>{
      const banner=(meta&&meta.banner&&meta.banner.imageURL)?meta.banner:null;
      const bannerConfigured=!!(meta&&meta.bannerConfigured);
      if(banner)writeCachedBanner(banner);
      else if(bannerConfigured)writeCachedBanner(null);
      const roadshow=(banner||bannerConfigured)?null:require('../../utils/wenyuan-roadshow')(zh);
      const patch={news,bannerConfigured,roadshow,newsLoading:false,newsError:''};
      if(!sameBanner(this.data.heroBanner,banner))patch.heroBanner=banner;
      this.setData(patch,()=>measure(this));
    },e=>this.setData({newsLoading:false,newsError:e.message}),zh);
    if (store.get().profile.onboarded) orders.act('rewardsInit').catch(ui.toast);
  },
  onHide() { orders.unbind(this);if(this.stopNews)this.stopNews(); },
  onUnload() { orders.unbind(this);if(this.stopNews)this.stopNews(); },
  refresh() {
    const state = store.get(), r = state.rewards || {}, campaigns = r.campaigns || [];
    const now = Date.now(), parseIso = (v) => Date.parse(String(v || '').replace(' ', 'T'));
    const event = campaigns.find(c => c.event && (!c.start || now >= parseIso(c.start)) && (!c.end || now < parseIso(c.end))) ||
      (now >= Date.parse('2026-10-01T00:00:00+08:00') && now < Date.parse('2026-10-08T00:00:00+08:00') ? (this.data.zh ? goldenWeekZh : goldenWeek) : null);
    const zh=this.data.zh,coupons=(r.coupons||[]).map(c=>({...c,title:zh&&c.titleZh||c.title,description:zh&&c.descriptionZh||c.description,sub:zh&&c.subZh||c.sub,displayEnd:couponDate(c.endLabel,zh)||c.endLabel||'',validity:validity(c,zh),cash:c.kind==='total'})).sort((a,b)=>Number(!!b.event)-Number(!!a.event));
    const {news:legacyNews,...rewardData}=r;
    const activeOffers=require('../../utils/news-offers').display(campaigns,zh,now);
    const roadshow=(this.data.heroBanner||this.data.bannerConfigured||this.data.newsLoading)?null:require('../../utils/wenyuan-roadshow')(zh);
    this.setData({...rewardData, coupons, campaigns, event,
      activeOffers: activeOffers.length ? activeOffers : [{ id: 'invite-bonus', title: zh ? '邀请新同学，领五折券' : 'Invite a classmate, get 50% off' }],
      latestOffer: activeOffers[0] || { id: 'invite-bonus', title: zh ? '邀请新同学，领五折券' : 'Invite a classmate, get 50% off' },roadshow,
      returning: campaigns.find(c => c.returning), campaignCards:campaigns.filter(c=>(!event||c.id!==event.id)&&(c.eligible||c.collected)).map(c=>({...c,title:zh&&c.titleZh||c.title,description:zh&&c.descriptionZh||c.description})),  registered: !!state.profile.onboarded&&!state.profile.loggedOut,
      showExamples: !state.profile.onboarded && !(r.coupons || []).length,
      ready: (r.coupons || []).filter(c => c.usable !== false && !c.usedBy && c.status !== 'used' && c.status !== 'reserved' && (!c.expiresAt || c.expiresAt > now)).length,
      toCollect: !state.profile.onboarded && event ? 1 : campaigns.filter(c => c.eligible && !c.collected).length},()=>{measure(this);if(this.couponFocus){this.couponFocus=false;wx.pageScrollTo({selector:'#my-coupons',duration:require('../../utils/motion').duration(250)});}});
  },
  async collect(e) {
    if (!this.data.registered) return this.register();
    if (this._collecting) return;
    this._collecting = true;
    try { await orders.act('collectCoupon', {campaignId: e.currentTarget.dataset.id}); }
    catch (err) { ui.toast(err); }
    finally { this._collecting = false; }
  },
  register() { wx.reLaunch({url: '/pages/profile/index'}); },
  use(e) { require('../../utils/nav').navigateTo({url: '/pages/takeaway/index?coupon=' + encodeURIComponent(e.currentTarget.dataset.id)}); },
  invite(e) { require('../../utils/nav').navigateTo({url: '/pages/invite/index' + (e && e.code ? '?invite=' + encodeURIComponent(e.code) : '')}); },
  onShareAppMessage() { return {title: this.data.zh ? '加入 Uniearn · 校园代取' : 'Join Uniearn · campus pickups', path: '/pages/invite/index?invite=' + this.data.inviteCode}; },
  onLoad(o={}) {if(o.section==='coupons'){this.couponFocus=true;this.setData({screen:'offers'});}if(o.openInvite==='1'||o.invite)this.invite({code:o.invite||''}); },
  openSection(e){const screen=e.currentTarget.dataset.screen;if(!['home','offers','university','uniearn'].includes(screen))return;this.setData({screen,selectedNews:null});wx.pageScrollTo({scrollTop:0,duration:0});measure(this);},
  backToNews(){this.setData({screen:'home',selectedNews:null});wx.pageScrollTo({scrollTop:0,duration:0});},
  openArticle(e){const id=String((e&&e.currentTarget&&e.currentTarget.dataset&&e.currentTarget.dataset.id)||'');const item=this.data.news.find(n=>String(n._id||n.id||'')===id);if(item){this.setData({selectedNews:item,screen:'article'});wx.pageScrollTo({scrollTop:0,duration:0});}},
  closeArticle(){this.setData({selectedNews:null,screen:'uniearn'});},
  previewBanner(){const b=this.data.heroBanner,url=b&&(b.localURL||b.imageURL);if(url&&typeof wx.previewImage==='function')wx.previewImage({urls:[url],current:url});},
  bannerImageError(){const b=this.data.heroBanner;if(b&&b.localURL){newsApi.clearCachedBannerFile();this.setData({'heroBanner.localURL':''});}},
  previewArticleCover(){const url=this.data.selectedNews&&this.data.selectedNews.coverURL;if(url&&typeof wx.previewImage==='function')wx.previewImage({urls:[url],current:url});},
  // 微信没有直接打开公众号主页的正式 API：能调用就调用，否则复制名称并提示搜索
  followOa(){
    const zh=this.data.zh, name='Uniearn';
    if(typeof wx.openOfficialAccountProfile==='function'){wx.openOfficialAccountProfile({username:name, fail:()=>this.copyOaName(name,zh)});return;}
    this.copyOaName(name,zh);
  },
  copyOaName(name,zh){
    wx.setClipboardData({data:name,success:()=>{
      wx.showModal({title:zh?'已复制公众号名称':'Name copied',content:zh?'打开微信「通讯录 → 公众号 → 搜索」粘贴并关注；关注后新单会推送到微信。':'Open WeChat → Official Accounts → Search, paste the name and follow. New orders will then be pushed to WeChat.',showCancel:false});
    }});
  },
  openCoupons(){require('../../utils/nav').navigateTo({url:'/pages/coupons/index'});},
  jobs() { wx.reLaunch({url: '/pages/jobs/index'}); }
});
