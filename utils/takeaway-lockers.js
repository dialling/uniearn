const campus=require('./campus');
const tc=require('./taicang-campus');

const shared=[
 {id:'fengshihui-kfc',value:'丰食汇KFC外卖柜',en:'Fengshihui KFC takeaway locker'},
 {id:'wenyuan-night-market',value:'文缘夜市门口外卖柜',en:'Locker at the Wenyuan night market entrance'},
 {id:'wenxing-southeast',value:'文星东南门口外卖点（翰林妈妈驿站对面）',en:'Wenxing southeast gate, opposite Hanlin Mama station'},
 {id:'wenxing-fruit-shop',value:'文星水果店门口外卖点',en:'Pickup point outside the Wenxing fruit shop'}
];
const wencui=[
 {id:'wencui-north',value:'文萃北门外卖柜',en:'Wencui north gate takeaway locker'},
 {id:'wencui-west',value:'文萃西门两个外卖柜',en:'The two takeaway lockers at Wencui west gate'}
];

const campusLockers=[
 {id:'south-hs',value:'西交利物浦南校区人文社科HS栋门口美团外卖柜',en:'South Campus HS Building Meituan locker'},
 {id:'south-db',value:'西交利物浦南校区DB栋设计楼门口美团外卖柜',en:'South Campus DB Design Building Meituan locker'},
 {id:'south-bs',value:'西交利物浦南校区BS栋商学院东1号门美团外卖柜',en:'South Campus BS Business School East Gate 1 Meituan locker'},
 {id:'south-ir',value:'西交利物浦南校区IR楼国际科研中心门口美团外卖柜',en:'South Campus IR International Research Centre Meituan locker'},
 {id:'south-as',value:'西交利物浦南校区AS楼影视艺术学院门口美团外卖柜',en:'South Campus AS Film & TV Arts Building Meituan locker'},
 {id:'north-math',value:'西交利物浦北校区数学楼西门绿化带处美团外卖柜',en:'North Campus Math Building West Gate Meituan locker'},
 {id:'north-eb',value:'西交利物浦北校区工科楼EB栋门口美团外卖柜',en:'North Campus EB Engineering Building Meituan locker'},
 {id:'north-fb',value:'西交利物浦大学基础楼门口美团外卖柜',en:'North Campus Foundation Building Meituan locker'},
 {id:'north-cb-east',value:'西交利物浦北校区中心楼东侧花坛台阶处美团外卖柜',en:'North Campus Central Building East Steps Meituan locker'},
 {id:'north-cb-south',value:'西交利物浦北校区中心楼南门入口处美团外卖柜',en:'North Campus Central Building South Gate Meituan locker'}
];

function options(address,language='zh'){
 if(tc.isTaicang(address&&address.campusId)){
  const presets=(tc.TAKEAWAY_LOCKERS||[]).slice();
  const items=presets.map(x=>({...x,label:language==='en'?(x.en||x.value):x.value}));
  if(presets.length)items.push({id:'other',value:'',label:language==='en'?'Other (type it yourself)':'其他（自行填写）'});
  return {group:presets.length?'taicang':'taicang-manual',manual:!presets.length,items};
 }
 const building=campus.areaOfBuilding(address.dorm);
 const area=address.destinationType==='place'?'':building?building.id:address.area;
 const common=area==='wenyuan'||area==='wenxing';
 const group=common?'wenyuan-wenxing':area==='wencui'?'wencui':area==='wenhui'?'wenhui':'manual';
 const presets=common?shared.concat(campusLockers):area==='wencui'?wencui.concat(campusLockers):[];
 const items=presets.map(x=>({...x,label:language==='en'?x.en:x.value}));
 if(common||area==='wencui')items.push({id:'other',value:'',label:language==='en'?'Other (type it yourself)':'其他（自行填写）'});
 return {group,manual:!presets.length,items};
}

function label(value,language='zh'){
 const preset=shared.concat(wencui,campusLockers,tc.TAKEAWAY_LOCKERS||[]).find(x=>x.value===value);
 return preset&&language==='en'?(preset.en||preset.value):String(value||'');
}

// Keep the most recent valid selection per account, campus and locker area.
function memoryScope(){const p=require('./store').get().profile;return (p.accountId||'local')+':'+(p.campusId||'sip');}
function selection(config,choice,custom){
 const item=config.items.find(x=>x.id===choice),manual=config.manual||choice==='other';
 if(config.manual?choice!=='other':!item)return null;
 const text=String(custom||'').trim(),point=manual?text:item.value;
 return point&&point.length<=200?{choice,custom:manual?text:''}:null;
}
function recall(address){
 const state=require('./store').get(),config=options(address),saved=(state.takeawayLockerMemory||{})[memoryScope()]?.[config.group];
 return saved?selection(config,saved.choice,saved.custom):null;
}
function remember(address,choice,custom){
 const config=options(address),saved=selection(config,choice,custom);if(!saved)return;
 const scope=memoryScope();require('./store').update(s=>{s.takeawayLockerMemory=s.takeawayLockerMemory||{};s.takeawayLockerMemory[scope]={...(s.takeawayLockerMemory[scope]||{}),[config.group]:saved};});
}
module.exports={options,label,memoryScope,recall,remember};
