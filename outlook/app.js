(function (){
'use strict';
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const M=$('#content'), panel=$('#panel'), Q=$('#query'), D=window.OUTLOOK, raw=window.DAILY_NEWS;
if (!raw || !D || !raw.news?.length) {
  M.innerHTML='<div class="card blank">资讯归档暂时无法加载。请刷新重试，或返回每日 AI 资讯。</div>';
  return;
}
const src='../', byID=new Map(raw.news.map(n=>[n.id,n]));
const pages={agenda:'发布日历',forecasts:'产品预测',leads:'市场线索',reviews:'验证记录'};
const all=Object.keys(pages).flatMap(group=>D[group].map(row=>({...row,group}))).filter(r=>r.refs.every(id=>byID.has(id)));
const lookup=new Map(all.map(r=>[r.id,r])), rec=r=>byID.get(r.refs[0]), group=g=>all.filter(r=>r.group===g);
const icons={
  search:'<circle cx="10.8" cy="10.8" r="7.1"/><path d="m16 16 5 5"/>',
  bookmark:'<path d="M6 4.6A1.6 1.6 0 0 1 7.6 3h8.8A1.6 1.6 0 0 1 18 4.6V21l-6-4-6 4Z"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18M8 14h.2m3.8 0h.2m3.8 0h.2M8 17.5h.2m3.8 0h.2"/>',
  left:'<path d="m14.5 6-6 6 6 6"/>',right:'<path d="m9.5 6 6 6-6 6"/>',
  arrow:'<path d="M4 12h16m-6-6 6 6-6 6"/>',ext:'<path d="m6 18 12-12M7 6h11v11"/>',
  close:'<path d="m6 6 12 12m-12 0L18 6"/>',info:'<circle cx="12" cy="12" r="9"/><path d="M12 16v-4m0-4h.01"/>',
  download:'<path d="M12 3v12m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/>',
  list:'<path d="M8 6h13M8 12h13M8 18h13M3 6h.1M3 12h.1M3 18h.1" stroke-width="2.1"/>',
  spark:'<path d="M11 3c1 6.7 2.7 8.2 9 9-6.3 1-8 2.3-9 9-1-6.7-2.7-8-9-9 6.3-.8 8-2.3 9-9ZM19 2v5m-2.5-2.5h5"/>',
  radar:'<circle cx="12" cy="12" r="9"/><path d="M12 12 21 3M12 7a5 5 0 1 0 5 5"/><circle cx="12" cy="12" r=".7" fill="currentColor"/>',
  pin:'<path d="M19 10c0 5-7 11-7 11s-7-6-7-11a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2.3"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  check:'<path d="m4 12 5 5L20 6"/>',book:'<path d="M12 7C9.5 5 6 4.5 2 5v14c4-.6 7.5-.1 10 2 2.5-2.1 6-2.6 10-2V5c-4-.5-7.5 0-10 2Zm0 0v14"/>',
  game:'<path d="M7 6h10c2 0 3 2 4 6s0 8-3 6l-3-3H9l-3 3c-3 2-4-2-3-6s2-6 4-6ZM6 11h4m-2-2v4m8-1h.2m2-2h.2"/>',
  art:'<path d="M5 17 16 3l5 5L7 19l-4 2Zm9-11 4 4"/>',
  glasses:'<path d="M2 12h8v3a4 4 0 0 1-8 0Zm12 0h8v3a4 4 0 0 1-8 0Zm-4 1h4M2 12l3-6m17 6-3-6"/>',
  film:'<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m10 9 5 3-5 3Z"/>',
  down:'<path d="m6 9 6 6 6-6"/>',filter:'<path d="M3 7h5m4 0h9M3 17h9m4 0h5"/><circle cx="10" cy="7" r="2"/><circle cx="14" cy="17" r="2"/>'
};
function i(name,size=18){return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]||''}</svg>`}
function esc(a){return String(a??'').replace(/[<>&"']/g,m=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'})[m])}
const pad=n=>String(n).padStart(2,'0'), iso=d=>d.toISOString().slice(0,10), date=s=>new Date(s+'T00:00:00Z'), plus=(s,n)=>iso(new Date(+date(s)+86400000*n)), ym=s=>s.slice(0,7);
const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date()), asYear=today.slice(0,4), wk=s=>'日一二三四五六'[date(s).getUTCDay()];
function fmt(s,year=false){return `${year||s.slice(0,4)!==asYear?s.slice(0,4)+' 年 ':''}${+s.slice(5,7)} 月 ${+s.slice(-2)} 日`}
function dateLabel(r){return esc(r.when)||(r.date?(r.end?fmt(r.date).replace(' 日','')+'–'+Number(r.end.slice(-2))+' 日':fmt(r.date)):r.verify?'复核日 '+fmt(r.verify):esc(r.after)||fmt(rec(r).issue)+'收录')}
const pick=(r,d)=>!!r.date&&r.date<=d&&(r.end||r.date)>=d;
const dated=group('agenda').filter(r=>r.date), floaters=group('agenda').filter(r=>!r.date);
const heroIds=dated.filter(r=>r.spotlight&&(r.end||r.date)>=today).map(r=>r.id);
const navId=()=>{const key=location.hash.slice(1).split('?')[0];return Object.hasOwn(pages,key)?key:'agenda'};
const initialFilter=()=>location.hash==='#forecasts?topic=games'?'AI + 游戏':'';
const key='daily-outlook-v1-stars';
let saved=new Set();try{saved=new Set(JSON.parse(localStorage.getItem(key)||'[]').filter(id=>lookup.has(id)))}catch{}
let page=navId(), view='list', month=ym(today), day='', filter='all', showPred=false, feature=0, kind=initialFilter(), stack=[], timer, savedOnly=false;
function setToast(msg){(panel.open?panel:document.body).append($('#toast'));$('#toast').textContent=msg;$('#toast').hidden=false;clearTimeout(timer);timer=setTimeout(()=>$('#toast').hidden=true,2300)}
function mark(r){let yn=saved.has(r.id);return `<button class="icononly flag ${yn?'on':''}" title="${yn?'取消关注':'加入关注'}" aria-label="${yn?'取消关注':'加入关注'} · ${esc(r.name)}" aria-pressed="${yn}" data-do="mark" data-id="${r.id}">${i('bookmark',18)}</button>`}
function tally(){const b=$('#saved-count');b.textContent=saved.size;b.hidden=!saved.size}
function logo(r){const file=raw.branding.icons[r.brand==='kimi'?'kimi-mono':r.brand]?.src;return `<span class="brand-icon ${r.brand}">${file?`<img src="${src+esc(file)}" alt="">`:i(r.brand,23)}</span>`}
function tab(value,label,action,active){return `<button data-do="${action}" data-id="${esc(value)}" class="${active===value?'selected':''}" aria-pressed="${active===value}">${label}</button>`}
function btn(action,id,label,cls='',title=''){return `<button class="${cls}" data-do="${action}" data-id="${esc(id)}" ${title?`title="${esc(title)}" aria-label="${esc(title)}"`:''}>${label}</button>`}
const more=(r,label='查看详情')=>btn('open',r.id,`${label} ${i('arrow',16)}`,'link');
function tag(r){const c=r.group==='forecasts'?'violet':r.group==='reviews'||r.type==='开放测试'?'green':/(调整|截止|测试中|报道)/.test(r.type)?'orange':'';return `<span class="tag ${c}">${esc(r.type)}</span>`}
function srcName(r){return esc(rec(r).vendor)}
function hasTitle(r){return `data-do="open" data-id="${r.id}"`}
function blank(label='暂无符合条件的内容',action='reset'){return `<div class="blank">${i('search',26)}<strong>${esc(label)}</strong>${btn(action,'','查看全部','link')}</div>`}
function head(name,extra=''){
 return `<div class="heading"><div><h1>${name}</h1><div class="stamp"><span class="live"></span>选题更新 ${fmt(D.asOf,true)}<span class="sep"></span>北京时间</div></div>${extra}</div>`
}
function controls(){return `<div class="opts"><div class="seg">${tab('list',i('list',16)+'时间轴','view',view)}${tab('month',i('calendar',16)+'月历','view',view)}</div>${btn('export','',i('download',17)+'<span>导出日历</span>','outline','导出当前范围的已排期事件')}</div>`}
function hero(){
 const r=lookup.get(heroIds[feature]);
 if(!r)return '<section class="card feed"><div class="titleline"><h2>待跟进</h2></div>'+[...dated.filter(r=>(r.end||r.date)>=today),...floaters].slice(0,2).map(row).join('')+'</section>';
 const img=rec(r).image;
 const copy=r.spotlight.map(esc);
 return `<article class="spot ${r.id}">${img?`<img class="spot-img" src="${src+esc(img.src)}" alt="${esc(img.alt)}"><span class="credit">${esc(img.label)}</span>`:'<canvas id="wave" aria-hidden="true"></canvas>'}
 <div class="shade"></div><div class="spot-copy"><div class="spot-kicker"><span class="beacon"></span>重点预告<span class="sep"></span>${dateLabel(r)}</div>
 <h2><button ${hasTitle(r)}>${copy[0]}<br>${copy[1]}</button></h2><div class="spot-details">${i(r.id==='force'?'pin':r.id==='party'?'game':'calendar',16)}${copy[2]}<span class="sep"></span>${copy[3]}</div>
 ${btn('open',r.id,'查看预告 '+i('arrow',17),'light')}</div>
 <div class="spot-switch"><div class="pages">${heroIds.map((id,j)=>btn('slide',j,`<span></span>`,j===feature?'active':'','第 '+(j+1)+' 项，'+lookup.get(id).name)).join('')}</div>${btn('turn',-1,i('left',18),'arrowbtn','上一条重点预告')}${btn('turn',1,i('right',18),'arrowbtn','下一条重点预告')}</div></article>`
}
function paint(){
 const el=$('#wave'); if(!el)return;
 const w=1380,h=560;el.width=w;el.height=h;
 const c=el.getContext('2d'),alt=feature===2;
 const bg=c.createLinearGradient(0,0,w,h);bg.addColorStop(0,'#101b43');bg.addColorStop(.45,'#112663');bg.addColorStop(1,alt?'#1f447e':'#242569');c.fillStyle=bg;c.fillRect(0,0,w,h);
 function glow(x,y,rx,ry,cl){c.save();c.translate(x,y);c.scale(rx,ry);let g=c.createRadialGradient(0,0,0,0,0,1);g.addColorStop(0,cl);g.addColorStop(1,'transparent');c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore()}
 glow(1020,350,760,480,alt?'#009fa6':'#214eff');glow(1260,110,430,360,alt?'#496fdb':'#6942e6');glow(760,450,440,180,'#007fae');
 let seed=1127;const rand=()=>{seed=seed*16807%2147483647;return seed/2147483647};
 c.globalCompositeOperation='lighter';
 for(let j=0;j<1060;j++){const x=rand()*w,y=rand()*h;c.fillStyle=`rgba(163,200,255,${rand()*.43})`;let a=rand()*1.8;c.fillRect(x,y,a,a)}
 // Curves span the whole canvas. Successive phase offsets form fine, folded bands of light.
 function line(f,start,end,y1,y2,col,opacity,thick){
  c.beginPath();c.moveTo(-60,start);
  c.bezierCurveTo(420,start+120,590,y1,856,290+f*72);c.bezierCurveTo(1080,y2,1150,end+40,1450,end);
  c.strokeStyle=col;c.globalAlpha=opacity;c.lineWidth=thick;c.stroke()
 }
 for(let k=0;k<93;k++){const t=k/92;line(t,380+200*t,20-110*t,0+550*t,487-720*t,'#5a91ff',.115,.9)}
 function ribbon(a,b,col1,col2,count,strength){
   const g=c.createLinearGradient(530,500,1370,130);g.addColorStop(0,col1);g.addColorStop(.52,col2);g.addColorStop(1,col1);
   for(let k=0;k<count;k++){
    const t=k/(count-1),p=a.map((v,j)=>v+(b[j]-v)*t);
    c.beginPath();c.moveTo(p[0],p[1]);for(let j=2;j<p.length;j+=6)c.bezierCurveTo(...p.slice(j,j+6));
    c.strokeStyle=g;c.globalAlpha=(.12+.23*Math.pow(Math.cos(t*3.14159),4))*strength;c.lineWidth=k===0||k===count-1?2.1:.95;c.stroke();
   }
 }
 ribbon([130,540,610,582,653,5,971,165,1150,255,1187,452,1475,155],[130,690,500,600,812,-52,975,202,1129,443,1340,156,1475,0],'#5274eb','#9754fe',74,.86);
 ribbon([50,536,640,635,650,52,977,255,1136,354,1198,281,1470,-88],[50,666,677,540,720,213,958,347,1150,455,1200,30,1470,20],'#104ec2','#49cbff',88,1.07);
 ribbon([175,480,584,244,694,640,977,282,1165,45,1190,50,1510,203],[175,560,580,133,735,790,1054,247,1190,15,1370,213,1510,226],'#738cff','#1b89fa',69,1.05);
 ribbon([60,430,480,104,790,320,983,395,1240,494,1378,118,1500,58],[60,430,480,240,740,44,1058,341,1260,530,1310,285,1500,89],'#6035df','#966bff',55,.69);
 c.globalAlpha=1;
 for(const [x,y,s] of [[1002,320,5.5],[846,141,3],[1243,80,3.5],[630,403,2.5],[1325,255,3.2],[1083,430,2],[1130,137,2.6],[705,245,2]]){
  glow(x,y,s*10,s*10,'#558be6');glow(x,y,18*s,s*.75,'#7fb4ff');glow(x,y,s*.65,8*s,'#9cd3fd');c.fillStyle='#fff';c.beginPath();c.arc(x,y,s*.76,0,Math.PI*2);c.fill()
 }
}

function monthTable(big=false){
 const start=month+'-01',n=(date(start).getUTCDay()+6)%7,days=new Date(Date.UTC(+month.slice(0,4),+month.slice(5),0)).getUTCDate(),amount=Math.ceil((days+n)/7)*7;
 const monthName=month.slice(0,4)+' 年 '+Number(month.slice(5))+' 月';
 return `<section class="card month ${big?'large':''}" aria-label="${monthName}日历">
 <div class="month-title"><h2>${monthName}</h2><div>${month!==ym(today)||day?btn('today','',big?'回到本月':'本月','link'):''}
 ${btn('move',-1,i('left',17),'icononly','上个月')}${btn('move',1,i('right',17),'icononly','下个月')}</div></div>
 <div class="week">${[...'一二三四五六日'].map(x=>`<span>${big?'周':''}${x}</span>`).join('')}</div>
 <div class="matrix" style="--rows:${amount/7}">${Array.from({length:amount},(_,k)=>{
 const d=plus(start,k-n),current=ym(d)===month,events=dated.filter(r=>pick(r,d)),checks=showPred?group('forecasts').filter(r=>r.verify===d):[];
 const yes=events.length>0,maybe=checks.length>0;
 return `<button data-do="date" data-id="${d}" aria-label="${fmt(d,true)}，${events.length} 条预告${maybe?'，'+checks.length+' 条预测复核':''}" class="cal-day${current?'':' muted'}${d===today?' now':''}${day===d?' chosen':''}${yes?' has':''}${maybe?' haspred':''}" aria-pressed="${day===d}">
 <span class="num">${+d.slice(-2)}</span><span class="points">${yes?'<b></b>':''}${maybe?'<b></b>':''}</span>
 ${big?`<span class="cal-labels">${events.map(r=>`<span>${esc(r.short||r.name)}</span>`).join('')}${checks.map(r=>`<span class="forecast-date">复核 · ${esc(rec(r).product)}</span>`).join('')}</span>`:''}</button>`}).join('')}</div>
 ${big?`<div class="month-foot"><span class="legend">已排期</span>${predSwitch()}</div>`:''}
 </section>`
}
function predSwitch(){return `<button class="predtoggle" role="switch" aria-checked="${showPred}" data-do="preds"><span class="sw"></span>显示预测复核日</button>`}
function dateset(){
 let items=dated.slice();
 if(showPred) items.push(...group('forecasts').map(r=>({...r,date:r.verify,pred:true})));
 items.sort((a,b)=>a.date.localeCompare(b.date));
 if(day)return items.filter(r=>pick(r,day));
 if(view==='month')return items.filter(r=>ym(r.date)<=month&&ym(r.end||r.date)>=month);
 if(filter==='unknown')return floaters;
 return items.filter(r=>(r.end||r.date)>=today&&(filter==='all'||r.date<plus(today,Number(filter))));
}
function row(r){
 const hasDate=r.date,dt=r.date||r.verify,dom=dt?.slice(-2);
 const dtlabel=hasDate?`<strong>${+dt.slice(5,7)}<small> / </small>${dom}</strong><span>${r.end?'至 '+r.end.slice(-2)+' 日':dt===today?'今天':dt===plus(today,1)?'明天':'周'+wk(dt)}</span>`:`<span class="no-day">${esc(r.when)}</span>`;
 return `<article class="timeline-row ${r.pred?'dotted':''}"><div class="when">${dtlabel}</div><div class="line"><b></b></div>${logo(r)}
 <div class="rowmain"><div class="rowmeta">${r.pred?'<span class="tag violet">预测复核</span>':tag(r)}<span>${srcName(r)}</span>${r.status?`<small>${esc(r.status)}</small>`:''}</div>
 <h3><button ${hasTitle(r)}>${esc(r.name)}</button></h3><p>${esc(r.pred?'仅为编辑核对日期，实际安排尚未确认。':r.note)}</p></div>
 <div class="rowops">${mark(r)}${btn('open',r.id,i('right',18),'icononly next','打开'+r.name)}</div></article>`
}
function watch(){
 return `<aside class="sidecol"><section class="card watch"><div class="titleline"><h2>${i('spark',20)}产品预测</h2><a class="link" href="#forecasts">查看全部 ${i('right',15)}</a></div>
 ${group('forecasts').slice(0,3).map(r=>`<article class="quick"><div>${logo(r)}<span>${esc(rec(r).product)}</span>${mark(r)}</div><h3><button ${hasTitle(r)}>${esc(r.name)}</button></h3><small>${esc(r.topic)}<em></em>${r.refs.length} 条依据</small></article>`).join('')}</section>
 <section class="card quick-leads"><div class="titleline"><h2>${i('radar',20)}市场线索</h2><a class="link" href="#leads">查看全部 ${i('right',15)}</a></div>
 ${group('leads').filter(r=>r.featured).map(r=>`<button class="lead-link" ${hasTitle(r)}>${esc(r.name)} ${i('right',16)}</button>`).join('')}</section></aside>`
}
function agenda(){
 const big=view==='month',rows=dateset(),filters=[['all','全部排期'],['7','未来 7 天'],['30','未来 30 天'],['unknown','日期待定']];
 const label=day?fmt(day)+' · 周'+wk(day):big?`${+month.slice(-2)} 月日程`:'近期日程';
 return head('发布日历',controls())+(big?monthTable(true):`<div class="grid topgrid">${hero()}${monthTable()}</div>`)+`<div class="grid lower"><section class="card feed" id="events">
  <div class="titleline"><h2>${label}<span class="count">${rows.length}</span></h2>${day?btn('clear-day','','清除选择 '+i('close',14),'link'):big?'':predSwitch()}</div>
  ${!big&&!day?`<div class="pills">${filters.map(x=>tab(x[0],x[1],'filter',filter)).join('')}</div>`:''}
  <div class="timeline">${rows.map(row).join('')||blank(day?'这一天没有已收录的日程':'这个月暂无已收录的日程')}</div>
  ${!day&&!big&&filter==='all'?btn('filter','unknown',i('clock',16)+' 另有 '+floaters.length+' 条日期待定的预告 '+i('arrow',16),'pending'):''}
 </section>${watch()}</div>`
}
function teaser(r){
 const g=r.group,fore=g==='forecasts',past=g==='reviews';
 return `<article class="card result ${g}">
  <div class="itemhead">${logo(r)}<div><strong>${esc(rec(r).product||rec(r).vendor)}</strong><small>${srcName(r)}</small></div>${mark(r)}</div>
  <div class="itemtopic">${tag(r)}<span>${fore?esc(r.topic):past?'历史预告':dateLabel(r)}</span></div>
  <h2><button ${hasTitle(r)}>${esc(r.name)}</button></h2>
  ${past?`<div class="compare"><div><small>${esc(r.before)}</small><p>${esc(r.plan)}</p></div><div><small>${esc(r.after)}</small><p>${esc(r.note)}</p></div></div>`:`<p>${esc(r.note)}</p>`}
  ${fore?`<div class="rationale"><b>判断依据</b>${esc(r.basis)}<b>变数</b>${esc(r.counter)}</div>`:''}
  <div class="itemfoot"><small>${fore?'把握'+esc(r.confidence)+' · '+fmt(r.verify)+'复核':past?r.refs.length+' 条档案':r.group==='leads'?'来源 · '+(rec(r).source?esc(new URL(rec(r).source).hostname.replace(/^www\./,'')):'站内归档'):esc(r.via)}</small>${more(r,fore?'查看验证条件':past?'对照原文':'查看详情')}</div></article>`
}
function reviewPage(){
 const queue=group('forecasts').sort((a,b)=>a.verify.localeCompare(b.verify));
 const history=group('reviews'),waiting=kind==='next';
 const description=waiting?'按预计复核日排列。到期后需核查实际证据，缺少材料的判断仍然待核。':'按原始预告和后续报道逐项对照。这些记录仅供复盘，不计入预测成绩。';
 const body=waiting?queue.map(r=>`<article class="card result awaiting">
   <div class="itemhead">${logo(r)}<div><strong>${esc(rec(r).product)}</strong><small>${srcName(r)}</small></div>${mark(r)}</div>
   <div class="itemtopic"><span class="tag violet">待验证</span><span>${fmt(r.verify)}复核</span></div>
   <h2><button ${hasTitle(r)}>${esc(r.name)}</button></h2><p>${esc(r.check)}</p>
   <div class="itemfoot"><small>${r.refs.length} 条归档依据</small>${more(r,'查看原判断')}</div></article>`).join(''):history.map(teaser).join('');
 return head(pages.reviews)+`<div class="intro">${i('info',17)}${description}</div>
 <div class="pills subnav">${tab('','历史预告对照 '+history.length,'kind',kind)}${tab('next','预测待复核 '+queue.length,'kind',kind)}</div>
 <div class="results">${body}</div>`
}
function listview(){
 if(page==='reviews')return reviewPage();
 const intro={forecasts:'以下是基于归档的编辑预测，尚未验证。复核日用于检查进展，不代表厂商的发布时间。',leads:'按来源追踪产品动向。每条线索都可回看原文，媒体报道和测试消息不会自动加入日历。'};
 const back=kind==='AI + 游戏'?'<a class="link game-back" href="../index.html#games">'+i('left',16)+' 返回 AI+游戏专题</a>':'';
 const field=page==='forecasts'?'topic':'type',items=group(page),opts=[...new Set(items.map(r=>r[field]))],list=items.filter(r=>!kind||r[field]===kind);
 return head(pages[page])+back+`<div class="intro">${i('info',17)}${intro[page]}</div><div class="pills subnav">${tab('','全部 '+items.length,'kind',kind)}${opts.map(x=>tab(x,esc(x),'kind',kind)).join('')}</div><div class="results">${list.map(teaser).join('')||blank('暂时没有这个方向的预测')}</div>`
}
function searchResults(){
 const term=Q.value.trim().toLowerCase(),tokens=term.split(/\s+/).filter(Boolean);
 const matches=all.filter(r=>(!savedOnly||saved.has(r.id))&&tokens.every(t=>[r.name,r.type,r.note,r.basis,r.topic,r.when,r.date,r.action,r.brand,...r.refs.flatMap(id=>{let n=byID.get(id);return [n.product,n.vendor,n.title,n.body]})].join(' ').toLowerCase().includes(t)));
 return head(savedOnly?'我的关注':'搜索结果',btn('reset','',i('left',16)+' 返回浏览','outline'))+`<p class="overview">${term?'“'+esc(term)+'” · ':''}共 ${matches.length} 项${savedOnly?' · 仅保存在本机浏览器':''}</p>`+
 (matches.length?Object.entries(pages).map(([g,label])=>{const rows=matches.filter(r=>r.group===g);return rows.length?`<h2 class="group-name">${label}<span class="count">${rows.length}</span></h2><div class="card compact">${rows.map(r=>`<article>${logo(r)}<div><button ${hasTitle(r)}>${esc(r.name)}</button><small>${dateLabel(r)} · ${esc(r.type)}</small></div>${mark(r)}</article>`).join('')}</div>`:''}).join(''):blank(savedOnly&&!term?'点击书签图标，收藏你想追踪的内容':'没有匹配项，试试产品或厂商名称'))
}
function render(){
 if(panel.open)panel.close();
 const searching=savedOnly||Q.value.trim();
 $('#nav').innerHTML=Object.entries(pages).map(([id,l])=>`<a href="#${id}" ${id===page&&!searching?'aria-current="page"':''}>${l}</a>`).join('');
 $('.saved').classList.toggle('active',savedOnly);tally();
 M.innerHTML=searching?searchResults():page==='agenda'?agenda():listview();
 document.title=(searching?(savedOnly?'我的关注':'搜索') :pages[page])+' · AI 前瞻';
 paint()
}

function sourceBox(n,index){
 let outside='';try{const url=new URL(n.source);if(url.protocol==='https:'||url.protocol==='http:')outside=`<a href="${esc(url.href)}" target="_blank" rel="noopener noreferrer">${esc(url.hostname.replace('www.',''))} ${i('ext',14)}</a>`}catch{}
 return `<details class="source" ${index===0?'open':''}><summary><span>${esc(n.title)}</span>${i('down',16)}</summary>
 <p>${esc(n.body)}</p><div class="ref-meta">${fmt(n.issue||n.collectedOn)}收录${n.eventDate?' · 事件日 '+fmt(n.eventDate):''}</div>
 <div class="ref-actions"><a href="${src}index.html#brief?event=${encodeURIComponent(n.id)}" target="_blank" rel="noopener">查看站内原稿 ${i('ext',14)}</a>${outside||'<small>原档未附外链</small>'}</div></details>`
}
function openDetail(id,back=false){
 const about=id==='about',r=lookup.get(id);
 if(!about&&!r)return;
 if(!panel.open)stack=[];
 if(!back)stack.push(id);
 let body='';
 if(about){
  body=`<h2 id="panel-title">数据与判断说明</h2>
  <div class="textblock"><h3>数据从哪里来</h3><p>本专题引用「每日 AI 资讯」的 ${raw.news.length} 条归档。前瞻选题截至 ${fmt(D.asOf,true)}，仅展示从中选出的日程与线索。后续归档不会自动生成新选题。</p>
  <h3>日程如何判断</h3><p>日历按原始材料中计划发生的日期排列。只公布月份或大致时间的事件列入「日期待定」。到期要核对结果，展出、预览和正式开放分开记录。</p>
  <h3>预测如何验证</h3><p>产品预测是编辑判断，未经验证，不是厂商公告。每条保留判断依据、变数、复核日期和可验证条件。把握程度为定性意见。没有可比证据时保持待核。历史预告与后续报道的对照不算预测成绩。</p>
  <h3>关注与导出</h3><p>这里的关注记录只保存在当前浏览器。关注不会发送通知。导出仅包含有明确日期的预告，不包含预测与复核日。</p></div>`
 }else{
  const fore=r.group==='forecasts',past=r.group==='reviews',isEvent=r.group==='agenda';
  const block=(title,copy,cls='')=>copy?`<section class="para ${cls}"><h3>${esc(title)}</h3><p>${esc(copy)}</p></section>`:'';
  const related=(r.related||[]).map(k=>lookup.get(k)).filter(Boolean);
  body=`<div class="detail-icon">${logo(r)}<span>${srcName(r)}<em></em>${pages[r.group]}</span>${mark(r)}</div>
    <h2 id="panel-title">${esc(r.name)}</h2><div class="detail-tags">${tag(r)}<span>${esc(r.via||(fore?'编辑预测 · 把握'+r.confidence:past?'历史预告对照':'归档线索'))}</span></div>
    <div class="datebar">${i('calendar',19)}<strong>${dateLabel(r)}</strong>${r.date?btn('one',r.id,`${i('download',15)} 导出此项`,'link'):''}</div>
    ${fore?`<div class="fineprint">提出于 ${fmt(r.proposed,true)} · 等待验证 · 复核日并非发布日期</div>`:''}
    ${past?block(r.before+' · 原计划',r.plan):''}
    ${block(fore?'编辑判断':past?'后续结果':isEvent?'预告内容':'线索摘要',r.note)}
    ${block('为什么这样判断',r.basis)}${block('可能的变数',r.counter)}${block('怎样验证',r.check,'tint')}${block(isEvent||fore?'值得关注':'下一步核对',r.action)}
    ${related.length?`<section class="para"><h3>关联内容</h3>${related.map(v=>`<button class="connection" ${hasTitle(v)}><small>${pages[v.group]}</small><span>${esc(v.name)}</span>${i('right',15)}</button>`).join('')}</section>`:''}
    <section class="para"><h3>归档依据 <span class="count">${r.refs.length}</span></h3>${r.refs.map((ref,j)=>sourceBox(byID.get(ref),j)).join('')}</section>`
 }
 $('#details').innerHTML=`<div class="drawer-head">${stack.length>1?btn('back','',i('left',16)+' 返回上一条','link'):'<span>AI 前瞻</span>'}${btn('close','',i('close',20),'icononly','关闭详情')}</div><div class="drawer-body">${body}</div>`;
 if(!panel.open)panel.showModal();panel.scrollTop=0;$('#panel-title').tabIndex=-1;$('#panel-title').focus({preventScroll:true})
}
function exportItems(items){
 const rows=items.filter(r=>r.group==='agenda'&&r.date);
 if(!rows.length){setToast('当前没有可导出的明确日期');return}
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Daily AI//Outlook//ZH','CALSCALE:GREGORIAN','METHOD:PUBLISH'];
 const safe=s=>s.replaceAll('\\','\\\\').replaceAll('\n','\\n').replaceAll(',','\\,').replaceAll(';','\\;');
 for(const r of rows){const n=rec(r);lines.push('BEGIN:VEVENT',`UID:daily-ai-outlook-${r.id}@maker-yoyo.github.io`,'DTSTAMP:'+new Date().toISOString().replace(/[-:]/g,'').split('.')[0]+'Z','DTSTART;VALUE=DATE:'+r.date.replaceAll('-',''),'DTEND;VALUE=DATE:'+plus(r.end||r.date,1).replaceAll('-',''),'SUMMARY:'+safe('【预告】'+r.name),'DESCRIPTION:'+safe(r.note+'\n'+(n.source||'')),'STATUS:TENTATIVE','TRANSP:TRANSPARENT','END:VEVENT')}
 lines.push('END:VCALENDAR');
 const encoder=new TextEncoder();
 const data=lines.map(s=>{let parts=[],part='',length=0;for(const c of s){const size=encoder.encode(c).length;if(length+size>75){parts.push(part);part=' ';length=1}part+=c;length+=size}return [...parts,part].join('\r\n')}).join('\r\n')+'\r\n';
 const a=document.createElement('a');a.download=`AI前瞻_${rows.length===1?rows[0].date:today}.ics`;a.href=URL.createObjectURL(new Blob([data],{type:'text/calendar;charset=utf-8'}));document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),1200);setToast(`已生成 ${rows.length} 条预告的日历文件`)
}
function reset(){savedOnly=false;Q.value='';kind='';filter='all';day='';month=ym(today);showPred=false;$('.top').classList.remove('m-search')}
function switchPage(){clearTimeout(timer);$('#toast').hidden=true;reset();page=navId();kind=initialFilter();view='list';feature=0;render();window.scrollTo(0,0)}
function move(n){let d=date(month+'-01');d.setUTCMonth(d.getUTCMonth()+n);month=ym(iso(d));day=''}
document.addEventListener('click',e=>{
 const a=e.target.closest('a[href^="#"]');if(a&&a.hash===location.hash&&a.hash==='#'+page){e.preventDefault();switchPage();return}
 if(e.target===panel){const b=panel.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)panel.close();return}
 let node=e.target.closest('[data-do]');
 if(!node&&!window.getSelection()?.toString()&&!e.target.closest('a,button,input')){
  node=e.target.closest('.timeline-row,.compact article,.result,.quick,.spot')?.querySelector('button[data-do="open"]');
 }
 if(!node)return;
 const op=node.dataset.do,id=node.dataset.id;
 if(op==='open'||op==='about'){openDetail(op==='about'?'about':id);return}
 if(op==='close'){panel.close();return}
 if(op==='back'){stack.pop();openDetail(stack.at(-1),true);return}
 if(op==='mark'){
  const include=!saved.has(id);if(include)saved.add(id);else saved.delete(id);
  let ok=true;try{localStorage.setItem(key,JSON.stringify([...saved]))}catch{ok=false}
  for(const b of $$('[data-do="mark"]'))if(b.dataset.id===id){b.classList.toggle('on',include);b.setAttribute('aria-pressed',String(include));b.title=include?'取消关注':'加入关注';b.setAttribute('aria-label',b.title+' · '+lookup.get(id).name)}
  tally();if(savedOnly&&!panel.open)render();setToast((include?'已加入我的关注':'已取消关注')+(ok?'':' · 仅本次打开有效'));return
 }
 if(op==='export'||op==='one'){exportItems(op==='one'?[lookup.get(id)]:dateset());return}
 if(op==='focus'){$('.top').classList.toggle('m-search');if($('.top').classList.contains('m-search'))Q.focus();else {Q.value='';render()}return}
 if(op==='slide'||op==='turn'){
  feature=op==='slide'?+id:(feature+Number(id)+heroIds.length)%heroIds.length;
  $('.spot').outerHTML=hero();paint();return
 }
 if(op==='kind'){
  kind=id;
  if(page==='forecasts')history.replaceState(null,'',kind==='AI + 游戏'?'#forecasts?topic=games':'#forecasts');
 }
 if(op==='view'){clearTimeout(timer);$('#toast').hidden=true;view=id;day='';filter='all';if(view==='list')month=ym(today)}
 if(op==='filter'){day='';filter=id;month=ym(today)}
 if(op==='move')move(+id);
 if(op==='today'){month=ym(today);day='';filter='all'}
 if(op==='date'){day=day===id?'':id;month=ym(id);filter='all'}
 if(op==='clear-day'){day='';month=view==='month'?month:ym(today)}
 if(op==='preds'){showPred=!showPred;if(filter==='unknown')filter='all'}
 if(op==='saved'){let was=savedOnly;reset();savedOnly=!was;window.scrollTo(0,0)}
 if(op==='reset'){reset();view='list';window.scrollTo(0,0)}
 render();
 if((op==='date'&&day)||(op==='filter'&&id==='unknown')||(op==='filter'&&innerWidth<760)){
  const el=$('#events');if(el&&(innerWidth<900||el.getBoundingClientRect().top>innerHeight-250||el.getBoundingClientRect().top<40))el.scrollIntoView({block:'start'})
 }
});
window.addEventListener('hashchange',switchPage);
Q.addEventListener('input',()=>{render();window.scrollTo(0,0)});
panel.addEventListener('close',()=>{if(!$('#toast'))return;$('#toast').hidden=true;document.body.append($('#toast'));if(savedOnly)render()});
document.addEventListener('keydown',e=>{
 if(panel.open)return;
 if(e.key==='/'&&document.activeElement!==Q&&!e.ctrlKey&&!e.metaKey){e.preventDefault();$('.top').classList.add('m-search');Q.focus()}
 if(e.key==='Escape'){Q.blur();reset();render()}
});
for(const el of $$('[data-i]'))el.innerHTML=i(el.dataset.i);
render()
})();
