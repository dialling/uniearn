const {ensureCloud}=require('./cloud');
const api=require('./api');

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

function normalizeBanner(raw){
  if(!raw||typeof raw!=='object'||!raw.image)return null;
  const image=String(raw.image||'').trim();
  const imageURL=resolveMediaUrl(image);
  if(!imageURL)return null;
  return {
    id:String(raw.id||'hero-banner'),
    image,
    imageURL,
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
      date:new Date(x.publishedAt+28800000).toISOString().slice(0,10),
    };
  });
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
    finally{if(!stopped)timer=setTimeout(pull,5000);}
  }
  pull();
  return ()=>{stopped=true;clearTimeout(timer);};
}

module.exports={call,display,displayBanner,resolveMediaUrl,subscribe};
