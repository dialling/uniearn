const {ensureCloud}=require('./cloud');
const api=require('./api');
const BANNER_META_KEY='ue_news_hero_banner_v1';
const BANNER_FILE_KEY='ue_news_hero_banner_file_v1';
let _inflightUrl='',_inflightPromise=null,_prefetched=false;

function resolveMediaUrl(raw){
  const u=String(raw||'').trim();
  if(!u)return '';
  if(/^(https?:|wxfile:|data:)/i.test(u))return u;
  if(u.startsWith('/')){
    let base='';
    try{const mod=require('./util');base=(mod&&mod.config&&mod.config.baseUrl)||'';}catch(_){}
    if(!base)base='https://pararouter.cn';
    return base.replace(/\/+$/,'')+u;
  }
  return '';
}

function cachedBannerFile(url){
  if(!url||typeof wx==='undefined'||!wx.getStorageSync)return '';
  try{
    const rec=wx.getStorageSync(BANNER_FILE_KEY);
    if(!rec||rec.url!==url||!rec.path)return '';
    if(typeof wx.getFileSystemManager==='function'){
      wx.getFileSystemManager().accessSync(rec.path);
    }
    return rec.path;
  }catch(_){return '';}
}

function clearCachedBannerFile(){
  if(typeof wx==='undefined')return;
  try{
    if(wx.removeStorageSync)wx.removeStorageSync(BANNER_FILE_KEY);
    else if(wx.setStorageSync)wx.setStorageSync(BANNER_FILE_KEY,null);
  }catch(_){}
}

function cacheBannerImage(url){
  if(!url||!/^https?:\/\//i.test(url)||typeof wx==='undefined'||typeof wx.downloadFile!=='function')return Promise.resolve('');
  const existing=cachedBannerFile(url);
  if(existing)return Promise.resolve(existing);
  if(_inflightPromise&&_inflightUrl===url)return _inflightPromise;
  _inflightUrl=url;
  _inflightPromise=new Promise(resolve=>{
    wx.downloadFile({
      url,
      success(res){
        if(!res||res.statusCode!==200||!res.tempFilePath)return resolve('');
        let finalPath=res.tempFilePath;
        try{
          const fs=typeof wx.getFileSystemManager==='function'?wx.getFileSystemManager():null;
          const dir=wx.env&&wx.env.USER_DATA_PATH;
          if(fs&&dir){
            const target=dir+'/ue_news_banner.img';
            try{fs.copyFileSync(res.tempFilePath,target);finalPath=target;}
            catch(_){try{finalPath=fs.saveFileSync(res.tempFilePath,target)||res.tempFilePath;}catch(__){}}
          }
          if(wx.setStorageSync)wx.setStorageSync(BANNER_FILE_KEY,{url,path:finalPath});
        }catch(_){}
        resolve(finalPath);
      },
      fail(){resolve('');},
    });
  }).finally(()=>{if(_inflightUrl===url){_inflightUrl='';_inflightPromise=null;}});
  return _inflightPromise;
}

function normalizeBanner(raw){
  if(!raw||typeof raw!=='object'||!raw.image)return null;
  const image=String(raw.image||'').trim();
  const imageURL=resolveMediaUrl(image);
  if(!imageURL)return null;
  const localURL=cachedBannerFile(imageURL);
  return {
    id:String(raw.id||'hero-banner'),
    image,
    imageURL,
    ...(localURL?{localURL}:{}),
    titleZh:raw.titleZh||'',
    titleEn:raw.titleEn||'',
    copyText:raw.copyText||'',
    updatedAt:Number(raw.updatedAt)||0,
  };
}

function displayBanner(banner,zh){
  const b=normalizeBanner(banner);
  if(!b)return null;
  return {...b,title:(zh?b.titleZh:b.titleEn)||b.titleZh||b.titleEn||''};
}

function readCachedBanner(zh){
  if(typeof wx==='undefined'||!wx.getStorageSync)return null;
  try{
    const raw=wx.getStorageSync(BANNER_META_KEY);
    return raw?displayBanner(raw,zh):null;
  }catch(_){return null;}
}

function writeCachedBanner(banner){
  if(typeof wx==='undefined')return;
  try{
    if(banner&&banner.imageURL){
      if(wx.setStorageSync)wx.setStorageSync(BANNER_META_KEY,banner);
      cacheBannerImage(banner.imageURL);
    }else{
      if(wx.removeStorageSync)wx.removeStorageSync(BANNER_META_KEY);
      else if(wx.setStorageSync)wx.setStorageSync(BANNER_META_KEY,null);
      clearCachedBannerFile();
    }
  }catch(_){}
}

// 动态走后端 /api/news（云函数 newsService 已停用）
async function call(action,extra={}){
  if(action!=='newsList')return {ok:true,items:[],banner:null,bannerConfigured:false};
  const res=await api.get('/api/news?limit='+(Number(extra.limit)||20));
  if(!res||res.ok===false){const e=Error((res&&res.message)||'动态加载失败 / Could not load news.');e.code=res&&res.error;throw e;}
  const banner=normalizeBanner(res.banner);
  const bannerConfigured='bannerConfigured' in res?!!res.bannerConfigured:!!banner;
  return {
    ok:true,
    banner,
    bannerConfigured,
    items:(res.items||[]).map(x=>{
      const id=String(x.id||x._id||'');
      return {id,_id:id,permanent:x.permanent||'',titleZh:x.titleZh,titleEn:x.titleEn,bodyZh:x.bodyZh,bodyEn:x.bodyEn,cover:x.cover||'',publishedAt:x.publishedAt||0};
    }),
  };
}

function formatDate(item){
  if(!item||item.permanent)return '';
  const ts=Number(item.publishedAt);
  if(!Number.isFinite(ts)||ts<=0||ts>=4000000000000)return '';
  return new Date(ts+28800000).toISOString().slice(0,10);
}

async function display(items,zh){
  const ids=[...new Set(items.filter(x=>!x.coverURL&&x.cover&&!resolveMediaUrl(x.cover)).map(x=>x.cover).filter(Boolean))];
  let urls={};
  if(ids.length){try{const r=await ensureCloud().getTempFileURL({fileList:ids});for(const x of r.fileList||[])if(x.tempFileURL)urls[x.fileID]=x.tempFileURL;}catch(_){} }
  return items.map(x=>{
    const id=String(x._id||x.id||'');
    return {
      ...x,
      id,
      _id:id,
      title:(zh?x.titleZh:x.titleEn)||x.titleZh||x.titleEn,
      body:(zh?x.bodyZh:x.bodyEn)||x.bodyZh||x.bodyEn,
      coverURL:x.coverURL||resolveMediaUrl(x.cover)||urls[x.cover]||'',
      date:formatDate(x),
    };
  });
}

function prefetch(){
  if(_prefetched)return;
  _prefetched=true;
  call('newsList',{limit:5}).then(r=>{
    if(r&&r.banner&&r.banner.imageURL)writeCachedBanner(r.banner);
    else if(r&&r.bannerConfigured)writeCachedBanner(null);
  }).catch(()=>{_prefetched=false;});
}

function subscribe(onData,onError,zh){
  let stopped=false,timer;
  async function pull(){
    try{
      const r=await call('newsList');
      const items=await display(r.items||[],zh);
      const banner=displayBanner(r.banner,zh);
      if(!stopped)onData(items,{banner,bannerConfigured:!!r.bannerConfigured});
    }
    catch(e){if(!stopped)onError(e);}
    finally{if(!stopped)timer=setTimeout(pull,30000);}
  }
  pull();
  return ()=>{stopped=true;clearTimeout(timer);};
}

module.exports={call,display,displayBanner,resolveMediaUrl,cachedBannerFile,clearCachedBannerFile,cacheBannerImage,readCachedBanner,writeCachedBanner,prefetch,subscribe};
