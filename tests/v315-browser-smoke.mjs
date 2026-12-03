import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
const key='utabloom-v315-development-book-v2',oldKey='utabloom-section-preview-v3147-library';
const url=process.env.UTABLOOM_TEST_URL||'http://127.0.0.1:8000/section-preview.html';
console.log('Testing '+url);
let pass=0,fail=0;
async function run(name,fn){try{await fn();pass++;console.log('PASS '+name)}catch(e){fail++;console.error('FAIL '+name+' '+e.message)}}
async function read(page){return page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key)}
async function pageFor(viewport,legacy){const page=await browser.newPage({viewport});page.setDefaultTimeout(5000);const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept().catch(e=>{if(!/Not attached to an active page|Target page, context or browser has been closed/.test(e.message))throw e}));if(legacy)await page.addInitScript(({key,value})=>{if(!localStorage.getItem(key))localStorage.setItem(key,value)},{key:oldKey,value:JSON.stringify(legacy)});await page.goto(url);return {page,errors}}
const {page:p,errors}=await pageFor({width:1280,height:900});
const click=selector=>p.locator(selector).click();
await run('initial page and settings',async()=>{await click('#nav-settings');assert.equal(await p.locator('#tone-settings-list .tone-setting-row').count(),4);assert.equal(await p.locator('#mark-color-mode').inputValue(),'uniform');assert.deepEqual(errors,[])});
await run('custom tone registration and persistence',async()=>{await click('#tone-add-setting');await p.locator('#tone-name').fill('透明感');await p.locator('#tone-color').fill('#365fa0');await p.locator('#tone-description').fill('柔らかく歌う');await click('#tone-form button[type=submit]');const b=await read(p);assert.equal(b.toneLibrary.find(t=>t.name==='透明感').description,'柔らかく歌う');assert.equal(await p.locator('#tone-settings-list .tone-setting-row').count(),5)});
await run('song registration',async()=>{await click('#nav-new');await p.locator('#song-title').fill('動作確認用');await p.locator('#song-lyrics').fill('花が咲く\n声を届ける');await click('#form-save');assert.equal((await read(p)).songs.length,1);assert.equal(await p.locator('#editor-view').isVisible(),true)});
let toneId;
await run('body tone selection, overwrite, undo',async()=>{toneId=(await read(p)).toneLibrary.find(t=>t.name==='透明感').id;await click('#lyrics .char[data-pos="0"]');await click('#lyrics .char[data-pos="2"]');await click('#voice-grid [data-symbol="'+toneId+'"]');let b=await read(p);assert.deepEqual(b.songs[0].content.tones,[{start:0,end:2,toneId}]);await click('#lyrics .char[data-pos="1"]');await click('#lyrics .char[data-pos="1"]');await click('#voice-grid [data-symbol="tone-edge"]');b=await read(p);assert.equal(b.songs[0].content.tones.length,3);await click('#undo');assert.deepEqual((await read(p)).songs[0].content.tones,[{start:0,end:2,toneId}])});
await run('new notation and small breath',async()=>{await click('#lyrics .char[data-pos="0"]');await click('#symbol-grid [data-symbol="♪↑"]');assert.ok((await read(p)).songs[0].content.marks.some(m=>m.symbol==='♪↑'));await click('#quick-small-breath');await click('#lyrics [data-gap="1"]');assert.ok((await read(p)).songs[0].content.breaths.some(b=>b.pos===1&&b.small===true));await click('#quick-breath');await click('#lyrics [data-gap="1"]');assert.equal((await read(p)).songs[0].content.breaths.filter(b=>b.pos===1).length,1);assert.ok(!(await read(p)).songs[0].content.breaths.find(b=>b.pos===1).small);await click('#quick-breath')});
await run('color modes and label setting',async()=>{await click('#nav-settings');await p.locator('#settings-view details').nth(1).locator('summary').click();await p.locator('#mark-color-mode').selectOption('linked');await p.locator('#settings-view details').nth(2).locator('summary').click();await p.locator('#show-tone-names').check();const b=await read(p);assert.equal(b.markSettings.mode,'linked');assert.equal(b.displaySettings.showToneNames,true);await click('#settings-back');assert.ok(await p.locator('#lyrics .tone-label').count()>0)});
await run('reload persistence',async()=>{await p.reload();const b=await read(p);assert.equal(b.markSettings.mode,'linked');assert.equal(b.songs[0].content.tones[0].toneId,toneId);assert.equal(b.toneLibrary.find(t=>t.id===toneId).name,'透明感');assert.deepEqual(errors,[])});
await run('rename, hide, and used-tone replacement',async()=>{await click('#nav-settings');let row=p.locator('.tone-setting-row').filter({hasText:'透明感'});await row.getByRole('button',{name:'編集',exact:true}).click();await p.locator('#tone-name').fill('澄んだ声');await click('#tone-form button[type=submit]');row=p.locator('.tone-setting-row').filter({hasText:'澄んだ声'});await row.getByRole('button',{name:'非表示',exact:true}).click();assert.equal((await read(p)).toneLibrary.find(t=>t.id===toneId).hidden,true);await row.getByRole('button',{name:'削除',exact:true}).click();await p.locator('#tone-delete-choice').selectOption('replace');await p.locator('#tone-replacement').selectOption('tone-falsetto');await click('#tone-delete-form button[type=submit]');const b=await read(p);assert.ok(!b.toneLibrary.some(t=>t.id===toneId));assert.ok(b.songs[0].content.tones.every(t=>t.toneId==='tone-falsetto'))});
const legacy=[{id:'legacy',title:'旧データ',artist:'',content:{text:'あいう',marks:[{id:'a',symbol:'裏',start:0,end:1},{id:'b',symbol:'息',start:1,end:2}],memos:[],prons:[],breaths:[],separators:[],sections:[]}}];
const {page:m,errors:me}=await pageFor({width:390,height:844},legacy);
await run('legacy migration on mobile viewport',async()=>{const b=await read(m);assert.equal(b.songs.length,1);assert.equal(b.markSettings.mode,'individual');assert.equal(b.songs[0].content.tones.length,3);assert.ok(b.toneLibrary.some(t=>t.id.startsWith('composite:')));assert.equal(await m.evaluate(k=>localStorage.getItem(k),oldKey),JSON.stringify(legacy));assert.deepEqual(me,[])});
await run('mobile settings navigation',async()=>{await m.locator('#nav-settings').click();assert.equal(await m.locator('#settings-view').isVisible(),true);assert.equal(await m.locator('#tone-settings-list .tone-setting-row').count(),5);assert.ok(await m.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))});

await run('pronunciation expression and local tone persistence',async()=>{
 await click('#nav-library');await p.locator('#song-list [data-edit]').first().click();
 await click('#lyrics .char[data-pos="5"]');await p.locator('#pron-input').fill('こえ');await click('#pron-save');
 await p.locator('#lyrics [data-pron-expression]').first().click();
 await p.locator('#pe-letters .pe-letter').first().click();await p.locator('#pe-letters .pe-letter').last().click();
 await p.locator('#pe-palette').getByRole('button',{name:'ウィスパー',exact:true}).click();
 await p.locator('#pe-mode').getByRole('button',{name:'˅ 小ブレス',exact:true}).click();
 await p.locator('#pe-letters .pe-gap').nth(1).click();await click('#pe-save');
 if(await p.locator('#pe-choice-dialog').isVisible())await p.locator('#pe-choice-actions').getByRole('button',{name:'保存する',exact:true}).click();
 await p.locator('#pron-expr-dialog').waitFor({state:'hidden'});
 const b=await read(p),pron=b.songs[0].content.prons[0];assert.deepEqual(pron.tones,[{start:0,end:1,toneId:'tone-whisper'}]);assert.ok(pron.expressions.some(x=>x.kind==='small-breath'&&x.pos===1));
 assert.ok(await p.locator('#lyrics .pron-char').count()===2);assert.deepEqual(errors,[]);
});
await run('individual color applied in rendered glyph and retained',async()=>{
 await click('#nav-settings');await p.locator('#settings-view details').nth(1).locator('summary').click();await p.locator('#mark-color-mode').selectOption('individual');
 await p.getByLabel('音程注意（上）の色',{exact:true}).fill('#123456');
 await p.locator('#mark-color-mode').selectOption('uniform');await p.locator('#mark-color-mode').selectOption('individual');
 assert.equal(await p.getByLabel('音程注意（上）の色',{exact:true}).inputValue(),'#123456');
 await click('#settings-back');
 const glyph=p.locator('#lyrics .mark-glyph[data-tone="♪↑"]').first();
 assert.equal(await glyph.evaluate(el=>getComputedStyle(el).color),'rgb(18, 52, 86)');
});
let savedFile;
await run('JSON backup, restore and reload',async()=>{
 await click('#nav-library');const down=p.waitForEvent('download');await click('#library-backup');const file=await down;const stream=await file.createReadStream();const parts=[];for await(const chunk of stream)parts.push(chunk);savedFile=Buffer.concat(parts);
 const data=JSON.parse(savedFile.toString());assert.equal(data.schemaVersion,2);assert.equal(data.songs[0].content.prons[0].tones[0].toneId,'tone-whisper');
 await p.locator('#library-restore-file').setInputFiles({name:'backup.json',mimeType:'application/json',buffer:savedFile});
 await p.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).songs.length===1,key);
 await p.reload();const actual=await read(p);assert.deepEqual(actual.songs,data.songs);assert.deepEqual(actual.toneLibrary,data.toneLibrary);assert.deepEqual(actual.markSettings,data.markSettings);
});
await run('invalid JSON restore keeps previous data',async()=>{
 const before=await read(p);await p.locator('#library-restore-file').setInputFiles({name:'bad.json',mimeType:'application/json',buffer:Buffer.from('{"format":"utabloom-songbook-v2","schemaVersion":999}')});await p.waitForTimeout(300);assert.deepEqual(await read(p),before);
});
await run('malformed storage protected from overwrite',async()=>{
 const q=await browser.newPage();q.on('dialog',d=>d.accept());
 await q.addInitScript(k=>{localStorage.setItem(k,'{broken')},key);await q.goto(url);
 assert.match(await q.locator('#library-storage-note').innerText(),/停止/);
 await q.locator('#nav-settings').click();await q.locator('#tone-add-setting').click();await q.locator('#tone-name').fill('保存不可');await q.locator('#tone-form button[type=submit]').click();
 assert.equal(await q.evaluate(k=>localStorage.getItem(k),key),'{broken');await q.close();
});


await run('category palette colors and voice text styling',async()=>{
 const q=await browser.newPage({viewport:{width:1280,height:900}});await q.goto(url);
 await q.locator('#nav-new').click();await q.locator('#song-title').fill('UI確認');await q.locator('#song-lyrics').fill('花が咲く');await q.locator('#form-save').click();
 const look=async id=>q.locator('#symbol-grid [data-symbol="'+id+'"]').evaluate(el=>{const c=getComputedStyle(el);return [c.color,c.backgroundColor,c.borderColor]});
 const groups=[['↗','↘','↻'],['━','〰','♪↑','♪↓'],['・','＜','＞']];
 const samples=[];
 for(const g of groups){const first=await look(g[0]);samples.push(first[0]);for(const id of g.slice(1))assert.deepEqual(await look(id),first)}
 assert.equal(new Set(samples).size,3);
 const points=await q.locator('#quick-breath,#quick-small-breath,#quick-separator').evaluateAll(es=>es.map(e=>getComputedStyle(e).color));assert.equal(new Set(points).size,1);assert.ok(!samples.includes(points[0]));
 const v=await q.locator('#voice-grid [data-voice]').first().evaluate(el=>{const c=getComputedStyle(el);return {stroke:c.webkitTextStrokeWidth,radius:c.borderRadius,height:el.getBoundingClientRect().height}});assert.equal(v.stroke,'0px');assert.ok(parseFloat(v.radius)>=12);assert.ok(v.height>=56);
 await q.locator('#voice-grid [data-tone-action="add"]').click();const dialog=q.locator('#tone-editor-dialog');assert.ok(await dialog.isVisible());
 assert.ok(parseFloat(await dialog.evaluate(e=>getComputedStyle(e).borderRadius))>=16);
 assert.ok(parseFloat(await q.locator('#tone-name').evaluate(e=>getComputedStyle(e).borderRadius))>=10);
 await q.locator('#tone-color').fill('#123456');assert.equal(await q.locator('#tone-color-preview').evaluate(e=>getComputedStyle(e).color),'rgb(18, 52, 86)');
 await q.locator('#tone-cancel').click();await q.locator('#nav-settings').click();assert.ok(await q.locator('#settings-view').isVisible());
 assert.ok(parseFloat(await q.locator('#tone-add-setting').evaluate(e=>getComputedStyle(e).borderRadius))>=10);
 const checkWidth=async label=>{const result=await q.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,overflow:[...document.querySelectorAll('body *')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.right>innerWidth+1&&getComputedStyle(e).position!=='fixed'}).slice(0,12).map(e=>({tag:e.tagName,id:e.id,className:String(e.className),right:Math.round(e.getBoundingClientRect().right)}))}));assert.ok(result.scroll<=result.width+1,label+' '+JSON.stringify(result))};
 await q.setViewportSize({width:390,height:844});await checkWidth('mobile settings');
 await q.locator('#settings-back').click();await checkWidth('mobile editor');
 await q.close();
});


await run('emphasis-whisper composite hidden by default and existing records preserved',async()=>{
 const legacy=[{id:'legacy-ew',title:'複合声色',artist:'',content:{text:'あい',marks:[{id:'e',symbol:'強',start:0,end:1},{id:'w',symbol:'息',start:0,end:1}],memos:[],prons:[],breaths:[],separators:[],sections:[]}}];
 const {page:q,errors}=await pageFor({width:1280,height:900},legacy);const cid='composite:tone-emphasis+tone-whisper';
 let bk=await read(q);assert.equal(bk.toneLibrary.find(t=>t.id===cid).hidden,true);assert.equal(bk.songs[0].content.tones[0].toneId,cid);
 assert.equal(await q.evaluate(k=>localStorage.getItem(k),oldKey),JSON.stringify(legacy));
 await q.locator('#nav-settings').click();let row=q.locator('.tone-setting-row').filter({hasText:'強調＋ウィスパー'});assert.match(await row.innerText(),/非表示/);
 await row.getByRole('button',{name:'再表示',exact:true}).click();await q.reload();assert.equal((await read(q)).toneLibrary.find(t=>t.id===cid).hidden,false);
 // Simulate a previously migrated unmodified dev.8 book, then verify one-time adjustment.
 bk=await read(q);let t=bk.toneLibrary.find(t=>t.id===cid);delete t.initialPaletteReviewed;t.hidden=false;
 await q.evaluate(({key,bk})=>localStorage.setItem(key,JSON.stringify(bk)),{key,bk});await q.reload();
 bk=await read(q);assert.equal(bk.toneLibrary.find(t=>t.id===cid).hidden,true);assert.equal(bk.songs[0].content.tones[0].toneId,cid);assert.deepEqual(errors,[]);await q.close();
});


await run('font independent glyphs, compact annotation spacing and sticky mode switch',async()=>{
 const q=await browser.newPage({viewport:{width:390,height:844}});const errors=[];q.on('pageerror',e=>errors.push(e.message));await q.goto(url);
 await q.locator('#nav-new').click();await q.locator('#song-title').fill('表示検証');await q.locator('#song-lyrics').fill('花が咲く声を届ける');await q.locator('#form-save').click();
 assert.equal(await q.locator('.star svg').count(),1);assert.equal(await q.locator('.star').textContent(),'');
 const wave=q.locator('#quick-buttons [data-symbol="〰"] .wave-glyph path');
 assert.equal(await wave.count(),1);assert.equal(await wave.evaluate(e=>getComputedStyle(e).stroke),'rgb(46, 104, 178)');
 await q.locator('#lyrics .char[data-pos="0"]').click();await q.locator('#quick-buttons [data-symbol="〰"]').click();assert.equal(await q.locator('#lyrics .mark-glyph[data-tone="〰"] svg').count(),1);
 const sticky=q.locator('#quick-palette .mode-switch');await sticky.locator('[data-mode="memo"]').click();assert.equal(await q.locator('#quick-memo-form').isVisible(),true);assert.equal(await q.locator('#quick-buttons').isVisible(),false);
 assert.equal(await q.locator('.workspace-head [data-mode="memo"]').getAttribute('aria-pressed'),'true');
 await q.locator('#quick-memo-input').fill('柔らかく歌う');await q.locator('#quick-memo-save').click();
 assert.equal((await read(q)).songs[0].content.memos[0].text,'柔らかく歌う');
 await sticky.locator('[data-mode="marks"]').click();assert.equal(await q.locator('#quick-buttons').isVisible(),true);assert.equal(await q.locator('#quick-memo-form').isVisible(),false);assert.equal(await q.locator('.workspace-head [data-mode="marks"]').getAttribute('aria-pressed'),'true');
 // An unrelated tall pronunciation must not raise a mark above its own short pronunciation.
 const compact=await q.evaluate(()=>{const source=[...document.scripts].map(s=>s.textContent).join('\n');const begin=source.indexOf('function compactAnnotationOffsets('),end=source.indexOf('// Layout-only spacing;',begin);if(begin<0||end<0)throw Error('Missing layout function');const calculate=new Function(source.slice(begin,end)+';return compactAnnotationOffsets;')();const items=[{lane:0,start:0,end:0,left:0,right:25,height:18},{lane:0,start:5,end:5,left:150,right:180,height:60},{lane:1,start:0,end:0,left:0,right:25,height:19}];const height=calculate(items);return {height,offset:items[2].bottomOffset}});
 assert.deepEqual(compact,{height:60,offset:20});
 // Check actual rendered bounds for overlapping and unrelated annotations.
 await q.locator('#nav-library').click();
 const bk=await read(q);const c=bk.songs[0].content;c.marks=[{id:'fall',symbol:'↘',start:0,end:0}];c.prons=[{id:'short',start:0,end:0,text:'は',expressions:[],tones:[]},{id:'tall',start:5,end:5,text:'こ',expressions:[{id:'p1',kind:'mark',symbol:'↗',start:0,end:0},{id:'p2',kind:'mark',symbol:'↘',start:0,end:0},{id:'p3',kind:'mark',symbol:'〰',start:0,end:0}],tones:[]}];
 await q.evaluate(({key,bk})=>localStorage.setItem(key,JSON.stringify(bk)),{key,bk});await q.reload();await q.locator('#song-list [data-edit]').first().click();
 const bounds=await q.evaluate(()=>{const fall=document.querySelector('#lyrics .mark-glyph[data-tone="↘"]').closest('.inline-annotation');const short=document.querySelector('#lyrics .pron-only[data-range-start="0"]');const tall=document.querySelector('#lyrics .pron-only[data-range-start="5"]');const f=fall.getBoundingClientRect(),p=short.getBoundingClientRect(),t=tall.getBoundingClientRect();return {gap:p.top-f.bottom,short:p.height,tall:t.height}});
 assert.ok(bounds.tall>bounds.short,'fixture requires tall pron '+JSON.stringify(bounds));assert.ok(bounds.gap>=-1&&bounds.gap<=5,'compact actual bounds '+JSON.stringify(bounds));assert.deepEqual(errors,[]);await q.close();
});


await run('adjacent long pronunciation and fall use local horizontal spacing',async()=>{
 const legacy=[{id:'spacing',title:'字間調整',artist:'',content:{text:'あいうえおかき',marks:[{id:'fall',symbol:'↘',start:3,end:3}],memos:[],prons:[{id:'long',start:0,end:2,text:'あいうえおかきくけ',expressions:[]}],breaths:[],separators:[],sections:[]}}];
 const {page:q,errors}=await pageFor({width:390,height:844},legacy);await q.locator('#song-list [data-edit]').first().click();
 const bounds=await q.evaluate(()=>{const f=document.querySelector('#lyrics .mark-glyph[data-tone="↘"]').closest('.inline-annotation');const p=document.querySelector('#lyrics .pron-only');const a=f.getBoundingClientRect(),b=p.getBoundingClientRect();const char=document.querySelector('#lyrics .char[data-pos="3"]');return {gap:a.left-b.right,vertical:Math.abs(a.bottom-b.bottom),padding:parseFloat(char.style.paddingLeft||0),sameRow:f.parentElement===p.parentElement,overflow:document.documentElement.scrollWidth>innerWidth+1}});
 console.log('Adjacent annotation bounds '+JSON.stringify(bounds));
 assert.ok(bounds.padding>0,'adjacent character expanded '+JSON.stringify(bounds));
 assert.equal(bounds.overflow,false);
 assert.ok(!bounds.sameRow||bounds.gap>=3&&bounds.vertical<=3,'adjacent notes must not need vertical stack '+JSON.stringify(bounds));
 assert.deepEqual(errors,[]);await q.close();
});


await run('tap selected lyrics to deselect, pronunciation parity and zoom safeguards',async()=>{
 const q=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});const errors=[];q.on('pageerror',e=>errors.push(e.message));q.on('dialog',d=>d.accept());await q.goto(url);
 await q.locator('#nav-new').tap();await q.locator('#song-title').fill('選択検証');await q.locator('#song-lyrics').fill('花が咲く声を届ける');await q.locator('#form-save').tap();
 const ch=i=>q.locator('#lyrics .char[data-pos="'+i+'"]'),count=()=>q.locator('#lyrics .char.selected').count();
 assert.equal(await q.locator('#quick-clear-selection,#clear,#pe-clear-selection').count(),0);
 await ch(0).tap();assert.equal(await count(),1);assert.match(await q.locator('#quick-context').innerText(),/始端/);
 await ch(0).tap();assert.equal(await count(),0);assert.match(await q.locator('#quick-context').innerText(),/最初の文字/);
 await ch(2).tap();await ch(4).tap();assert.equal(await count(),3);await ch(3).tap();assert.equal(await count(),0);
 await ch(4).tap();await ch(2).tap();assert.equal(await count(),3);await ch(2).tap();assert.equal(await count(),0);
 await ch(0).tap();await ch(1).tap();await ch(4).tap();assert.equal(await count(),1);assert.ok(await ch(4).evaluate(e=>e.classList.contains('selected')));
 await q.locator('#quick-buttons [data-symbol="↘"]').tap();
 const before=await read(q);assert.equal(before.songs[0].content.marks[0].start,4);assert.equal(before.songs[0].content.marks[0].end,4);
 await ch(4).tap();assert.equal(await count(),0);assert.deepEqual(await read(q),before);
 await q.locator('#quick-small-breath').tap();await q.locator('#quick-small-breath').tap();assert.equal(await q.locator('#quick-small-breath').getAttribute('aria-pressed'),'false');
 await ch(1).tap();await q.locator('#quick-pron-toggle').tap();assert.ok(parseFloat(await q.locator('#quick-pron-input').evaluate(e=>getComputedStyle(e).fontSize))>=16);
 await q.locator('#quick-pron-input').fill('があ');await q.locator('#quick-pron-save').tap();await q.locator('#lyrics [data-pron-expression]').first().tap();
 const letters=q.locator('#pe-letters .pe-letter'),selected=q.locator('#pe-letters .pe-letter[aria-pressed=true]');
 await letters.first().tap();assert.equal(await selected.count(),1);await letters.first().tap();assert.equal(await selected.count(),0);
 await letters.first().tap();await letters.last().tap();assert.equal(await selected.count(),2);await letters.last().tap();assert.equal(await selected.count(),0);
 const point=q.locator('#pe-mode').getByRole('button',{name:'˅ 小ブレス',exact:true});await point.tap();await point.tap();assert.equal(await point.getAttribute('aria-pressed'),'false');await q.locator('#pe-cancel').tap();
 await q.locator('#quick-palette [data-mode="memo"]').tap();assert.ok(parseFloat(await q.locator('#quick-memo-input').evaluate(e=>getComputedStyle(e).fontSize))>=16);
 assert.match(await ch(0).evaluate(e=>getComputedStyle(e).touchAction),/pan-y.*pinch-zoom|pinch-zoom.*pan-y/);
 assert.ok(!/user-scalable\s*=\s*no|maximum-scale\s*=\s*1(?:\D|$)/.test(await q.locator('meta[name=viewport]').getAttribute('content')));
 assert.ok(await q.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 assert.deepEqual(errors,[]);await q.close();
});


await run('sticky palette does not grow on selection; inspector edits on demand',async()=>{
 const q=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});const errors=[];q.on('pageerror',e=>errors.push(e.message));q.on('dialog',d=>d.accept());await q.goto(url);
 await q.locator('#nav-new').tap();await q.locator('#song-title').fill('注釈一覧検証');await q.locator('#song-lyrics').fill(Array.from({length:22},()=> '花が咲く声を届ける').join('\n'));await q.locator('#form-save').tap();
 const ch=i=>q.locator('#lyrics .char[data-pos="'+i+'"]'),palette=q.locator('#quick-palette'),trigger=q.locator('#selection-inspector-open'),dlg=q.locator('#selection-inspector-dialog');
 const height=()=>palette.evaluate(e=>e.getBoundingClientRect().height);
 await ch(45).scrollIntoViewIfNeeded();await q.evaluate(()=>window.scrollBy(0,-100));
 const h0=await height();assert.ok(await trigger.isDisabled());
 await ch(45).tap();assert.equal(await trigger.innerText(),'注釈 0件');assert.ok(Math.abs(await height()-h0)<=1);
 for(const symbol of ['↗','↘','↻','〰'])await q.locator('#quick-buttons [data-symbol="'+symbol+'"]').tap();
 assert.equal(await trigger.innerText(),'注釈 4件');assert.equal(await dlg.isVisible(),false);assert.ok(Math.abs(await height()-h0)<=1);
 await ch(45).tap();assert.equal(await trigger.innerText(),'注釈 0件');await ch(45).tap();
 assert.equal(await trigger.innerText(),'注釈 4件');assert.equal(await dlg.isVisible(),false);assert.ok(Math.abs(await height()-h0)<=1);
 const visible=await ch(45).evaluate(e=>{const a=e.getBoundingClientRect(),p=document.querySelector('#quick-palette').getBoundingClientRect();return a.top>=p.bottom-1&&a.bottom<=innerHeight+1});assert.ok(visible,'selected lyric visible below sticky palette');
 await trigger.tap();assert.ok(await dlg.isVisible());assert.equal(await dlg.locator('.scoped-annotation').count(),4);
 await dlg.locator('[data-scope-change-symbol]').first().selectOption('━');assert.ok((await read(q)).songs[0].content.marks.some(m=>m.symbol==='━'&&m.start===45));
 await dlg.locator('[data-scope-delete]').first().tap();assert.equal(await dlg.locator('.scoped-annotation').count(),3);
 await q.locator('#selection-inspector-close').tap();assert.equal(await dlg.isVisible(),false);assert.equal(await trigger.innerText(),'注釈 3件');assert.ok(Math.abs(await height()-h0)<=1);
 await q.locator('#quick-palette [data-mode="memo"]').tap();assert.ok(await trigger.isDisabled());assert.equal(await dlg.isVisible(),false);
 assert.deepEqual(errors,[]);await q.close();
});


await run('pronunciation dialog keeps sticky palette height and selected lyric stable',async()=>{
 const q=await browser.newPage({viewport:{width:390,height:720},hasTouch:true,isMobile:true});const errors=[];q.on('pageerror',e=>errors.push(e.message));q.on('dialog',d=>d.accept());await q.goto(url);
 await q.locator('#nav-new').tap();await q.locator('#song-title').fill('発音位置検証');await q.locator('#song-lyrics').fill(Array.from({length:25},()=> '花が咲く声を届ける').join('\n'));await q.locator('#form-save').tap();
 const ch=i=>q.locator('#lyrics .char[data-pos="'+i+'"]'),dlg=q.locator('#quick-pron-dialog');
 await ch(45).scrollIntoViewIfNeeded();await q.evaluate(()=>window.scrollBy(0,-160));await ch(45).tap();
 const geometry=()=>q.evaluate(()=>{const p=document.querySelector('#quick-palette').getBoundingClientRect(),c=document.querySelector('#lyrics .char.selected').getBoundingClientRect();return {height:p.height,top:c.top,bottom:c.bottom,paletteBottom:p.bottom,scroll:scrollY}});
 const before=await geometry();await q.locator('#quick-pron-toggle').tap();assert.ok(await dlg.isVisible());assert.equal(await q.locator('#quick-pron-target').innerText(),await ch(45).innerText());assert.equal(await q.locator('#quick-palette #quick-pron-form').count(),0);
 const opened=await geometry();assert.ok(Math.abs(opened.height-before.height)<=1);assert.ok(Math.abs(opened.top-before.top)<=1);assert.ok(Math.abs(opened.scroll-before.scroll)<=1);
 await q.locator('#quick-pron-close').tap();assert.equal(await dlg.isVisible(),false);const closed=await geometry();assert.ok(Math.abs(closed.top-before.top)<=1);assert.ok(Math.abs(closed.height-before.height)<=1);
 await q.locator('#quick-pron-toggle').tap();await q.locator('#quick-pron-input').fill('よみ');await q.locator('#quick-pron-save').tap();assert.equal(await dlg.isVisible(),false);
 const after=await geometry();assert.ok(Math.abs(after.height-before.height)<=1);assert.ok(after.top>=after.paletteBottom-1&&after.bottom<=720+1,'selected lyric visible '+JSON.stringify(after));assert.equal((await read(q)).songs[0].content.prons[0].text,'よみ');
 assert.deepEqual(errors,[]);await q.close();
});


await run('pronunciation dialog fits keyboard-reduced visual viewport and preserves IME',async()=>{
 const q=await browser.newPage({viewport:{width:390,height:720},hasTouch:true,isMobile:true});const errors=[];q.on('pageerror',e=>errors.push(e.message));await q.goto(url);
 await q.locator('#nav-new').tap();await q.locator('#song-title').fill('キーボード検証');await q.locator('#song-lyrics').fill('歌を届ける');await q.locator('#form-save').tap();
 await q.locator('#lyrics .char[data-pos="0"]').tap();await q.locator('#quick-pron-toggle').tap();
 const dialog=q.locator('#quick-pron-dialog'),input=q.locator('#quick-pron-input'),save=q.locator('#quick-pron-save');
 await input.fill('うた');
 // Simulate iOS: layout viewport stays 720px, keyboard leaves a smaller visual viewport.
 await q.evaluate(()=>{const v=visualViewport;Object.defineProperties(v,{height:{configurable:true,get:()=>280},offsetTop:{configurable:true,get:()=>45},width:{configurable:true,get:()=>390},offsetLeft:{configurable:true,get:()=>0}});v.dispatchEvent(new Event('resize'));v.dispatchEvent(new Event('scroll'))});
 await q.waitForFunction(()=>document.querySelector('#quick-pron-dialog').hasAttribute('data-compact'));
 const bounds=await q.evaluate(()=>{const rect=id=>{const b=document.getElementById(id).getBoundingClientRect();return {top:b.top,bottom:b.bottom,left:b.left,right:b.right}};return {dialog:rect('quick-pron-dialog'),input:rect('quick-pron-input'),save:rect('quick-pron-save'),layoutHeight:innerHeight}});
 console.log('Keyboard viewport bounds '+JSON.stringify(bounds));
 assert.ok(bounds.layoutHeight>325);
 for(const k of ['dialog','input','save']){assert.ok(bounds[k].top>=45&&bounds[k].bottom<=325&&bounds[k].left>=0&&bounds[k].right<=390,k+' outside keyboard-safe area '+JSON.stringify(bounds))}
 await input.dispatchEvent('keydown',{key:'Enter',isComposing:true,keyCode:229});assert.ok(await dialog.isVisible());
 await q.evaluate(()=>{const v=visualViewport;for(const k of ['height','offsetTop','width','offsetLeft'])delete v[k];v.dispatchEvent(new Event('resize'))});
 await q.waitForFunction(()=>!document.querySelector('#quick-pron-dialog').hasAttribute('data-compact'));
 await save.tap();assert.ok(!(await dialog.isVisible()));assert.equal((await read(q)).songs[0].content.prons[0].text,'うた');assert.deepEqual(errors,[]);await q.close();
});


await run('trace selection with desktop mouse and real Chromium touch gestures',async()=>{
 const q=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});const errors=[];q.on('pageerror',e=>errors.push(e.message));await q.goto(url);
 await q.locator('#nav-new').tap();await q.locator('#song-title').fill('なぞり選択検証');await q.locator('#song-lyrics').fill(Array.from({length:24},()=> '花が咲く声を届ける').join('\n'));await q.locator('#form-save').tap();
 const ch=i=>q.locator('#lyrics .char[data-pos="'+i+'"]'),positions=()=>q.locator('#lyrics .char.selected').evaluateAll(es=>es.map(e=>Number(e.dataset.pos)));
 const xy=async el=>{const b=await el.boundingBox();return {x:Math.round(b.x+b.width/2),y:Math.round(b.y+b.height/2)}};
 const expose=async pos=>{await q.evaluate(pos=>{const c=document.querySelector('#lyrics .char[data-pos="'+pos+'"]'),p=document.querySelector('#quick-palette');const box=c.getBoundingClientRect(),height=p.getBoundingClientRect().height;window.scrollTo({top:scrollY+box.top+box.height/2-(height+innerHeight)/2,behavior:'instant'})},pos);await q.waitForTimeout(80)};
 await expose(44);
 const cdp=await q.context().newCDPSession(q);
 const touch=async (type,p)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:p?[{x:p.x,y:p.y,id:1}]:[]});
 const a=await xy(ch(41)),b=await xy(ch(44));
 const hit=async p=>q.evaluate(({x,y})=>document.elementFromPoint(x,y)?.closest('.char')?.dataset.pos,p);
 assert.equal(await hit(a),'41','trace start must be exposed '+JSON.stringify(a));assert.equal(await hit(b),'44','trace end must be exposed '+JSON.stringify(b));
 await q.evaluate(()=>{window.traceEvents=[];for(const name of ['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture','touchstart','touchmove','touchend','touchcancel'])document.addEventListener(name,e=>window.traceEvents.push([name,e.target.className,e.clientX,e.clientY,e.pointerType,e.isPrimary]),true)});

 await touch('touchStart',a);
 for(let i=1;i<=5;i++)await touch('touchMove',{x:Math.round(a.x+(b.x-a.x)*i/5),y:Math.round(a.y+(b.y-a.y)*i/5)});
 assert.deepEqual(await positions(),[41,42,43,44],'live preview '+JSON.stringify(await q.evaluate(()=>window.traceEvents)));
 await touch('touchEnd');assert.deepEqual(await positions(),[41,42,43,44],'confirmed range');
 await q.locator('#quick-buttons [data-symbol="↘"]').tap();assert.ok((await read(q)).songs[0].content.marks.some(m=>m.start===41&&m.end===44&&m.symbol==='↘'));
 await ch(42).tap();assert.deepEqual(await positions(),[]);
 const from=await xy(ch(45)),to=await xy(ch(42));
 await q.mouse.move(from.x,from.y);await q.mouse.down();await q.mouse.move(to.x,to.y,{steps:6});await q.mouse.up();assert.deepEqual(await positions(),[42,43,44,45]);
 await ch(43).tap();assert.deepEqual(await positions(),[]);
 const p=await xy(ch(44)),scroll=await q.evaluate(()=>scrollY);await touch('touchStart',p);
 for(let i=1;i<=5;i++)await touch('touchMove',{x:p.x,y:p.y-i*25});
 await touch('touchEnd');await q.waitForTimeout(150);assert.deepEqual(await positions(),[]);assert.ok(await q.evaluate(()=>scrollY)>scroll,'vertical gesture must scroll');
 await expose(44);await ch(44).tap();await q.locator('#quick-pron-toggle').tap();await q.locator('#quick-pron-input').fill('こえ');await q.locator('#quick-pron-save').tap();await q.locator('#lyrics [data-pron-expression]').first().tap();
 const letters=q.locator('#pe-letters .pe-letter'),f=await xy(letters.first()),z=await xy(letters.last());await q.mouse.move(f.x,f.y);await q.mouse.down();await q.mouse.move(z.x,z.y,{steps:5});await q.mouse.up();assert.equal(await letters.count(),2);assert.equal(await q.locator('#pe-letters .pe-letter[aria-pressed=true]').count(),2);
 await q.locator('#pe-cancel').tap();assert.deepEqual(errors,[]);await q.close();
});


await run('compact mobile ribbon and stable lyric position after editing',async()=>{
 const q=await browser.newPage({viewport:{width:390,height:720},hasTouch:true,isMobile:true});const errors=[];q.on('pageerror',e=>errors.push(e.message));await q.goto(url);
 await q.locator('#nav-new').tap();await q.locator('#song-title').fill('追従位置検証');await q.locator('#song-lyrics').fill(Array.from({length:30},()=> '花が咲く声を届ける').join('\n'));await q.locator('#form-save').tap();
 const ch=i=>q.locator('#lyrics .char[data-pos="'+i+'"]'),p=q.locator('#quick-palette'),r=q.locator('#quick-buttons');
 const expose=async i=>q.evaluate(i=>{const c=document.querySelector('#lyrics .char[data-pos="'+i+'"]').getBoundingClientRect(),p=document.querySelector('#quick-palette').getBoundingClientRect();window.scrollTo({top:scrollY+c.top-(p.height+innerHeight)/2,behavior:'instant'})},i);
 await expose(45);await ch(45).tap();
 const bounds=()=>q.evaluate(()=>{const p=document.querySelector('#quick-palette').getBoundingClientRect(),c=document.querySelector('#lyrics .char.selected').getBoundingClientRect(),r=document.querySelector('#quick-buttons');return {height:p.height,paletteBottom:p.bottom,top:c.top,bottom:c.bottom,rows:[...r.querySelectorAll('.quick-ribbon')].map(e=>({scrollWidth:e.scrollWidth,clientWidth:e.clientWidth,top:e.getBoundingClientRect().top,bottom:e.getBoundingClientRect().bottom})),overflow:document.documentElement.scrollWidth>innerWidth+1}});
 const before=await bounds();console.log('Compact ribbon '+JSON.stringify(before));assert.ok(before.height<=240);assert.equal(before.rows.length,2);assert.ok(before.rows.every(r=>r.scrollWidth>r.clientWidth));assert.ok(before.rows[1].top>=before.rows[0].bottom);assert.equal(before.overflow,false);
 const upper=q.locator('#quick-notation-row'),lower=q.locator('#quick-expression-row');
 assert.deepEqual(await upper.locator('.quick-symbol-group').evaluateAll(es=>es.map(e=>e.getAttribute('aria-label'))),['抑揚','音の持続・変化','強弱']);
 assert.deepEqual(await lower.locator('.quick-symbol-group').evaluateAll(es=>es.map(e=>e.getAttribute('aria-label'))),['声色','ブレス・フレージング']);
 await upper.evaluate(e=>e.scrollLeft=e.scrollWidth);assert.ok(await upper.evaluate(e=>e.scrollLeft)>0);assert.equal(await lower.evaluate(e=>e.scrollLeft),0);
 await lower.evaluate(e=>e.scrollLeft=e.scrollWidth);const secondScroll=await lower.evaluate(e=>e.scrollLeft);assert.ok(secondScroll>0);await upper.evaluate(e=>e.scrollLeft=0);assert.equal(await lower.evaluate(e=>e.scrollLeft),secondScroll);
 assert.ok(await q.locator('#quick-palette-head #quick-pron-toggle, .quick-palette-head #quick-pron-toggle').isVisible());
 await q.locator('#quick-buttons [data-symbol="↘"]').tap();const marked=await bounds();assert.ok(Math.abs(marked.top-before.top)<=2,'mark anchor '+JSON.stringify({before,marked}));assert.ok(marked.top>=marked.paletteBottom-1);
 await q.locator('#quick-buttons [data-symbol="tone-edge"]').tap();assert.ok(Math.abs((await bounds()).top-before.top)<=2);
 await q.locator('#quick-pron-toggle').tap();await q.locator('#quick-pron-input').fill('こえ');await q.locator('#quick-pron-save').tap();const after=await bounds();assert.ok(Math.abs(after.top-before.top)<=2,'pron anchor '+JSON.stringify(after));assert.ok(after.top>=after.paletteBottom-1&&after.bottom<=720);
 await q.locator('#quick-palette [data-mode="memo"]').tap();const memo=await bounds();assert.ok(memo.height<=170);assert.equal(await upper.isVisible(),false);assert.equal(await lower.isVisible(),false);assert.ok(memo.top>=memo.paletteBottom-1);await q.locator('#quick-memo-input').fill('やさしく');await q.locator('#quick-memo-save').tap();assert.ok((await bounds()).top>=(await bounds()).paletteBottom-1);assert.deepEqual(errors,[]);await q.close();
});


await run('independent singing memo below lyrics and pronunciation color controls',async()=>{
 const q=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});const errors=[];q.on('pageerror',e=>errors.push(e.message));await q.goto(url);
 await q.locator('#nav-new').tap();await q.locator('#song-title').fill('歌唱メモ検証');await q.locator('#song-lyrics').fill('花が咲く\n声を届ける');await q.locator('#form-save').tap();
 const c=q.locator('#lyrics .char[data-pos="0"]');await c.tap();await q.locator('#quick-pron-toggle').tap();await q.locator('#quick-pron-input').fill('はな');await q.locator('#quick-pron-save').tap();
 await q.locator('#singing-memo-open').tap();await q.locator('#singing-memo-input').fill('顎の力を抜いて息を流す');await q.locator('#singing-memo-save').tap();
 let bk=await read(q);assert.equal(bk.songs[0].content.singingMemos[0].text,'顎の力を抜いて息を流す');assert.equal(bk.songs[0].content.prons[0].text,'はな');assert.equal(bk.songs[0].content.memos.length,0);
 const chip=q.locator('#lyrics .singing-memo-chip'),pron=q.locator('#lyrics .pron-reading');
 assert.equal(await pron.evaluate(e=>getComputedStyle(e).color),'rgb(0, 0, 0)');
 const geo=await q.evaluate(()=>{const r=e=>e.getBoundingClientRect(),c=r(document.querySelector('#lyrics .char[data-pos="0"]')),m=r(document.querySelector('#lyrics .singing-memo-chip')),p=r(document.querySelector('#lyrics .pron-reading'));return {charBottom:c.bottom,memoTop:m.top,pronBottom:p.bottom,charTop:c.top}});assert.ok(geo.memoTop>=geo.charBottom-1&&geo.pronBottom<=geo.charTop+1,JSON.stringify(geo));
 await chip.tap();assert.equal(await q.locator('#singing-memo-input').inputValue(),'顎の力を抜いて息を流す');await q.locator('#singing-memo-input').fill('息を流す');await q.locator('#singing-memo-visible').uncheck();await q.locator('#singing-memo-save').tap();assert.equal(await chip.count(),0);
 await q.locator('#singing-memo-open').tap();await q.locator('#singing-memo-visible').check();await q.locator('#singing-memo-close').tap();assert.equal(await chip.count(),1);
 await q.locator('#quick-buttons [data-symbol="tone-edge"]').tap();assert.equal(await pron.evaluate(e=>getComputedStyle(e).color),'rgb(0, 0, 0)');
 await q.locator('#nav-settings').tap();await q.locator('#pron-color-mode').evaluate(e=>e.closest('details').open=true);await q.locator('#pron-color-mode').selectOption('linked');await q.locator('#settings-back').tap();assert.notEqual(await pron.evaluate(e=>getComputedStyle(e).color),'rgb(0, 0, 0)');
 await q.reload();bk=await read(q);assert.equal(bk.displaySettings.pronColorMode,'linked');assert.equal(bk.songs[0].content.singingMemos[0].text,'息を流す');
 await q.locator('#song-list [data-open]').first().tap();await q.locator('#reader-lyrics .singing-memo-chip').tap();assert.equal(await q.locator('#singing-memo-read').innerText(),'息を流す');assert.equal(await q.locator('#singing-memo-controls').isVisible(),false);await q.locator('#singing-memo-close').tap();await q.locator('#nav-library').tap();await q.locator('#song-list [data-edit]').first().tap();await q.locator('#lyrics .singing-memo-chip').tap();await q.locator('#singing-memo-delete').tap();assert.equal((await read(q)).songs[0].content.singingMemos.length,0);assert.equal((await read(q)).songs[0].content.prons.length,1);assert.deepEqual(errors,[]);await q.close();
});


await run('pronunciation-only underline removed while mark underline and saved pronunciation remain',async()=>{
 const q=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});const errors=[];q.on('pageerror',e=>errors.push(e.message));await q.goto(url);
 await q.locator('#nav-new').tap();await q.locator('#song-title').fill('下線検証');await q.locator('#song-lyrics').fill('花が咲く');await q.locator('#form-save').tap();
 const c=q.locator('#lyrics .char[data-pos="0"]');await c.tap();await q.locator('#quick-pron-toggle').tap();await q.locator('#quick-pron-input').fill('はな');await q.locator('#quick-pron-save').tap();
 const bg=el=>el.evaluate(e=>getComputedStyle(e).backgroundImage);
 assert.equal(await bg(c),'none');assert.equal(await q.locator('#lyrics .pron-reading').innerText(),'はな');
 await q.locator('#quick-buttons [data-symbol="↘"]').tap();
 const marked=await bg(c);assert.match(marked,/linear-gradient/);assert.ok(!marked.includes('32, 170, 165'));assert.equal(await c.evaluate(e=>e.style.backgroundSize),'100% 4px');
 assert.equal((await read(q)).songs[0].content.prons[0].text,'はな');
 await q.locator('#nav-library').tap();await q.locator('#song-list [data-open]').first().tap();
 assert.equal(await bg(q.locator('#reader-lyrics .char[data-pos="0"]')),marked);assert.equal(await q.locator('#reader-lyrics .pron-reading').innerText(),'はな');
 assert.deepEqual(errors,[]);await q.close();
});


await run('explicit pronunciation tone remains visible and modal return restores edited lyric',async()=>{
 const q=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});const errors=[];q.on('pageerror',e=>errors.push(e.message));await q.goto(url);
 await q.locator('#nav-new').tap();await q.locator('#song-title').fill('声色と復帰位置');await q.locator('#song-lyrics').fill(Array.from({length:35},()=> '花が咲く声を届ける').join('\n'));await q.locator('#form-save').tap();
 const c=i=>q.locator('#lyrics .char[data-pos="'+i+'"]');
 const expose=async i=>q.evaluate(i=>{const c=document.querySelector('#lyrics .char[data-pos="'+i+'"]').getBoundingClientRect(),p=document.querySelector('#quick-palette').getBoundingClientRect();window.scrollTo({top:scrollY+c.top-(p.height+innerHeight)/2,behavior:'instant'})},i);
 await expose(65);await c(65).tap();await q.locator('#quick-pron-toggle').tap();await q.locator('#quick-pron-input').fill('まいわ');await q.locator('#quick-pron-save').tap();
 await q.waitForTimeout(750);await expose(65);const a=q.locator('#lyrics [data-pron-expression]').first();
 const rect=()=>c(65).evaluate(e=>{const r=e.getBoundingClientRect();return {top:r.top,bottom:r.bottom,palette:document.querySelector('#quick-palette').getBoundingClientRect().bottom}});
 const before=await rect();await a.tap();const letters=q.locator('#pe-letters .pe-letter');await letters.last().tap();await q.locator('#pe-palette').getByRole('button',{name:'裏声',exact:true}).tap();
 const expected=await letters.last().evaluate(e=>getComputedStyle(e).color);assert.notEqual(expected,'rgb(0, 0, 0)');assert.notEqual(expected,await letters.first().evaluate(e=>getComputedStyle(e).color));
 // Simulate a native focus/viewport scroll while the modal is open.
 await q.evaluate(()=>window.scrollBy({top:550,behavior:'instant'}));
 await q.locator('#pe-save').tap();await q.locator('#pron-expr-dialog').waitFor({state:'hidden'});await q.waitForTimeout(750);
 const after=await rect();console.log('Modal return '+JSON.stringify({before,after}));assert.ok(Math.abs(after.top-before.top)<=3&&after.top>=after.palette-1);
 const rendered=q.locator('#lyrics .pron-char');assert.equal(await rendered.last().evaluate(e=>getComputedStyle(e).color),expected);assert.equal(await rendered.first().evaluate(e=>getComputedStyle(e).color),'rgb(0, 0, 0)');
 assert.equal((await read(q)).displaySettings.pronColorMode,'independent');assert.equal((await read(q)).songs[0].content.prons[0].tones[0].toneId,'tone-falsetto');
 // A subsequent user scroll must not be undone.
 await q.evaluate(()=>window.scrollBy({top:100,behavior:'instant'}));const sc=await q.evaluate(()=>scrollY);await q.waitForTimeout(150);assert.equal(await q.evaluate(()=>scrollY),sc);
 assert.deepEqual(errors,[]);await q.close();
});

await browser.close();
console.log('RESULT '+pass+' passed, '+fail+' failed');if(fail)process.exitCode=1;
