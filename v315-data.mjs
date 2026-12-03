/* UtaBloom v3.15.0: pure data model. Not connected to the editor yet. */
const LEGACY_TONES=[
 {id:'tone-whisper',symbol:'息',name:'ウィスパー',color:'#177b76'},
 {id:'tone-emphasis',symbol:'強',name:'強調',color:'#a15e17'},
 {id:'tone-falsetto',symbol:'裏',name:'裏声',color:'#654ab5'},
 {id:'tone-edge',symbol:'エ',name:'エッジ',color:'#b54362'}
];
const PRIORITY=['エ','裏','強','息'];
const MARK_COLORS={'↗':'#6949bd','↘':'#bd446e','↻':'#4766b4','━':'#2e68b2','〰':'#7d4caa','♪↑':'#53515e','♪↓':'#53515e','・':'#ad4f92','＜':'#277f65','＞':'#b45c3a','breath':'#98601c','small-breath':'#98601c','separator':'#98601c'};
const BASIC_COLOR='#53515e';
const clone=x=>JSON.parse(JSON.stringify(x));
const isColor=x=>typeof x==='string'&&/^#[0-9a-f]{6}$/i.test(x);
const isRange=(x,n)=>x&&Number.isInteger(x.start)&&Number.isInteger(x.end)&&x.start>=0&&x.start<=x.end&&x.end<n;
const initialTones=()=>LEGACY_TONES.map(({symbol,...t})=>({...t,description:'',hidden:false}));
function defaults(existing=false){return {toneLibrary:initialTones(),markSettings:{mode:existing?'individual':'uniform',baseColor:BASIC_COLOR,colors:{...MARK_COLORS}},displaySettings:{showToneNames:false,showSingingMemos:true,pronColorMode:'independent'},tutorial:{completed:[],skipped:[]}}}
function compressTones(cells){
 const out=[];
 for(let i=0;i<cells.length;i++){
  const id=cells[i];if(!id)continue;
  const last=out[out.length-1];if(last&&last.toneId===id&&last.end===i-1)last.end=i;
  else out.push({start:i,end:i,toneId:id});
 }return out;
}
function toneCells(ranges,n){
 if(!Number.isInteger(n)||n<0)throw Error('Invalid text length');
 if(!Array.isArray(ranges))throw Error('Invalid tone ranges');
 const cells=Array(n).fill(null);
 for(const x of ranges){
  if(!isRange(x,n)||typeof x.toneId!=='string'||!x.toneId)throw Error('Invalid tone range');
  for(let i=x.start;i<=x.end;i++){if(cells[i]!==null)throw Error('Overlapping tone ranges');cells[i]=x.toneId}
 }return cells;
}
function replaceToneRange(ranges,n,start,end,toneId){
 if(!isRange({start,end},n)||!(toneId===null||typeof toneId==='string'&&toneId))throw Error('Invalid tone selection');
 const cells=toneCells(ranges,n);for(let i=start;i<=end;i++)cells[i]=toneId;
 return compressTones(cells);
}
function migrateLegacyRanges(marks,text,library){
 if(typeof text!=='string'||!Array.isArray(marks))throw Error('Invalid legacy marks');
 const n=Array.from(text).length,cells=Array.from({length:n},()=>new Set()),kept=[];
 for(const m of marks){
  if(!m||!isRange(m,n))throw Error('Invalid legacy mark');
  if(!PRIORITY.includes(m.symbol)){kept.push(m);continue}
  for(let i=m.start;i<=m.end;i++)cells[i].add(m.symbol);
 }
 const ids=cells.map(set=>{
  const symbols=PRIORITY.filter(x=>set.has(x));if(!symbols.length)return null;
  const tones=symbols.map(symbol=>LEGACY_TONES.find(x=>x.symbol===symbol));
  if(tones.length===1)return tones[0].id;
  const id='composite:'+tones.map(t=>t.id).join('+');
  if(!library.some(t=>t.id===id)){const omit=id==='composite:tone-emphasis+tone-whisper';library.push({id,name:tones.map(t=>t.name).join('＋'),color:tones[0].color,description:'旧版の複合声色',hidden:omit,legacySymbols:symbols,...(omit?{initialPaletteReviewed:true}:{})});}
  return id;
 });
 return {marks:kept,tones:compressTones(ids)};
}
function migrateV314Library(raw){
 if(!Array.isArray(raw))throw Error('Expected legacy song array');
 const songs=clone(raw),settings=defaults(songs.length>0),library=settings.toneLibrary,ids=new Set();
 for(const song of songs){
  if(!song||typeof song.id!=='string'||ids.has(song.id)||!song.content||typeof song.content.text!=='string')throw Error('Invalid legacy song');
  ids.add(song.id);
  const c=song.content;
  if('tones' in c)throw Error('Already migrated or mixed schema');
  const result=migrateLegacyRanges(c.marks??[],c.text,library);
  c.marks=result.marks;c.singingMemos??=[];c.tones=result.tones;
  for(const p of c.prons??[]){
   if('tones' in p)throw Error('Already migrated pronunciation');
   const expr=p.expressions??[];
   if(!Array.isArray(expr))throw Error('Invalid pronunciation expressions');
   const r=migrateLegacyRanges(expr.filter(x=>x.kind==='mark'),p.text,library);
   p.expressions=[...r.marks,...expr.filter(x=>x.kind!=='mark')];p.tones=r.tones;
  }
 }
 return {format:'utabloom-songbook-v2',schemaVersion:2,songs,...settings};
}
function countToneSongs(songs,id){
 return songs.filter(s=>s.content.tones?.some(x=>x.toneId===id)||s.content.prons?.some(p=>p.tones?.some(x=>x.toneId===id))).length;
}
function replaceToneReferences(songs,id,replacement){
 if(id===replacement)throw Error('Replacement must differ');
 const out=clone(songs);
 for(const s of out){
  for(const target of [s.content,...(s.content.prons??[])]){
   const cells=toneCells(target.tones??[],Array.from(target.text).length);
   target.tones=compressTones(cells.map(x=>x===id?replacement:x));
  }
 }return out;
}
function markColor(settings,symbol,tones,library){
 const base=settings.baseColor;
 if(settings.mode==='uniform')return base;
 if(settings.mode==='individual')return settings.colors[symbol]??base;
 if(settings.mode!=='linked')throw Error('Unknown color mode');
 if(['breath','small-breath','separator','♪↑','♪↓'].includes(symbol))return base;
 const ids=new Set(tones);
 if(ids.size!==1||ids.has(null)||ids.has(undefined))return base;
 return library.find(t=>t.id===[...ids][0])?.color??base;
}
export {defaults,compressTones,toneCells,replaceToneRange,migrateV314Library,countToneSongs,replaceToneReferences,markColor,isColor};
