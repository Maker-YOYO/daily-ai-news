(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const raw = window.DAILY_NEWS, D = window.OUTLOOK, T = window.OUTLOOK_TOPICS;
  const V = $('#view'), Q = $('#query'), panel = $('#panel');
  if (!raw?.news || !D?.agenda || !T?.items || !window.NEWS_ICONS) {
    V.innerHTML = '<p class="o-blank">前瞻数据暂不可用，请刷新后再试。</p>';
    return;
  }
  const root = '../', home = '../index.html#';
  const pages = {forecasts:'产品动向',leads:'市场风声',agenda:'发布日历',reviews:'后续进展'};
  const esc = value => String(value ?? '').replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]));
  const icon = (name, size=18) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${
    (window.NEWS_ICONS[name]||[]).map(([tag,attrs])=>`<${tag} ${Object.entries(attrs).map(([k,v])=>`${k}="${esc(v)}"`).join(' ')}></${tag}>`).join('')
  }</svg>`;
  const dayNow = () => new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  let today = dayNow();
  const iso = d => d.toISOString().slice(0,10);
  const date = s => new Date(s+'T00:00:00Z');
  const shift = (s,n) => iso(new Date(+date(s)+n*86400000));
  const month = s => s.slice(0,7);
  const md = (s,full=false) => (full || s.slice(0,4)!==today.slice(0,4) ? s.slice(0,4)+' 年 ':'') + (+s.slice(5,7))+' 月 '+(+s.slice(-2))+' 日';
  const range = r => r.when || md(r.date) + (r.end ? ' — '+(month(r.date)===month(r.end)?Number(r.end.slice(-2))+' 日':md(r.end)) : '');
  const overlaps = (r,d) => r.date && r.date<=d && (r.end||r.date)>=d;
  const news = new Map(raw.news.map(n=>[n.id,n]));
  const newest = raw.news.reduce((max,n)=>n.issue > max?n.issue:max,'');
  const eligible = Object.keys(pages).flatMap(group=>D[group].map(r=>({
    ...r,group,checks:T.checks.filter(c=>c.target===r.id).sort((a,b)=>a.date.localeCompare(b.date))
  })));
  const index = new Map(eligible.map(r=>[r.id,r]));
  if (index.size!==eligible.length || eligible.some(r=>!r.refs.length || r.refs.some(id=>!news.has(id)))) {
    V.innerHTML='<p class="o-blank">前瞻数据暂不可用，请刷新后再试。</p>';
    return;
  }
  const last = r => r.checks.at(-1);
  const done = r => last(r) && last(r).result!=='待验证';
  const key='daily-outlook-v1-stars';
  let saved=new Set();
  try {
    const old=JSON.parse(localStorage.getItem(key)||'[]');
    if(Array.isArray(old)) saved=new Set(old.filter(s=>typeof s==='string'));
  } catch {}
  const navItems = [
    ['动态',['brief','Newspaper','今日速览'],['games','Gamepad2','AI+游戏'],['','CalendarDays','AI 前瞻'],['capital','ChartNoAxesColumnIncreasing','融资与并购']],
    ['研究资料',['products','Star','重点关注'],['products?catalog=all','Box','产品与项目'],['cases','LayoutGrid','应用案例'],['reviews','BookOpen','测评与调研'],['people','UsersRound','团队与人物']],
    ['信息来源',['watch','Link2','来源与账号']]
  ];
  $('#site-nav').innerHTML=navItems.map(([name,...items])=>`<div class="nav-group"><h2>${name}</h2>${items.map(([hash,i,label])=>`<a href="${hash?home+hash:'#forecasts'}" ${hash?'':'aria-current="page"'}>${icon(i)}${label}</a>`).join('')}</div>`).join('')+
    `<details class="nav-reference"><summary>${icon('BookOpen')}研究参考<span class="nav-chevron">${icon('ChevronDown')}</span></summary><a href="${home}concepts">技术与趋势</a><a href="${home}plan">应用与评估</a></details>`;
  document.querySelectorAll('[data-icon]').forEach(e=>e.innerHTML=icon(e.dataset.icon,20));
  const btn = (op,value,html,cls='',extra='') => `<button type="button" class="${cls}" data-op="${op}" data-value="${esc(value)}" ${extra}>${html}</button>`;


  const enc=encodeURIComponent;
  const roles=['制作人','策划','美术','程序','AI产品'];
  const official = label => ['官方确认','官方线索'].includes(label);
  const distinct = items => [...new Set(items.filter(Boolean))];
  const http = link => /^https?:\/\//i.test(link || '');
  const outside = (n,label='查看原文')=>http(n?.source)?`<a class="plain-link" href="${esc(n.source)}" target="_blank" rel="noopener noreferrer">${icon('ArrowUpRight',16)}${label}</a>`:'';
  const direct = (id,title='站内资讯')=>`<a class="plain-link" href="${home}brief?event=${enc(id)}" target="_blank" rel="noopener">${esc(title)}${icon('ArrowUpRight',15)}</a>`;
  const tone=t=>({'视频生成':'orange','AI + 游戏':'green','大模型':'blue','智能体':'slate','开发工具':'blue','智能硬件':'orange'})[t]||'green';
  const tool=(op,label,name,v='')=>btn(op,v,icon(name,18),'icon-button',`aria-label="${esc(label)}" title="${esc(label)}"`);
  const chip=(op,value,label,yes,cls='')=>btn(op,value,esc(label),cls,`aria-pressed="${yes}"`);
  const sourceFlag=label=>`<span class="${official(label)?'official-source':'other-source'}">${esc(label)}</span>`;
  const tag=(label,t='green')=>`<span class="category-label tone-${t}">${esc(label)}</span>`;
  const normalize = text => text.normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim();
  const modelKey = text => normalize(text).replace(/[\s\p{Pd}_]+/gu,'');
  // 主站优先使用已登记产品，未登记的产品按厂商和产品名生成档案地址。
  const aliases=new Map();
  for(const c of raw.editorial.companies) for(const name of [c.name,...(c.aliases||[])]) aliases.set(normalize(name),c.id);
  function product(n){
    if(!n.product)return '';
    const owners=n.vendor.split(/\s+\/\s+|、/).map(v=>normalize(v)).filter(Boolean).map(v=>aliases.get(v)||'archive:'+v);
    const parts=[n.product,...n.product.split(/\s+\/\s+|、|；/)].map(modelKey).filter(Boolean);
    const match=raw.editorial.products.find(p=>owners.includes(p.company)&&parts.some(v=>p.aliases.some(a=>modelKey(a)===v)||p.prefixes.some(k=>v.startsWith(modelKey(k)))));
    const profile=match?'product:'+match.id:`product:archive:${owners[0]||''}:${normalize(n.product)}`;
    return `<a class="plain-link" href="${home}products?profile=${enc(profile)}">${esc(match?.name||n.product)}档案</a>`;
  }
  function glyph(r){
    const name=r.brand==='kimi'?'kimi-mono':r.brand;
    const src=raw.branding.icons[name]?.src;
    return src?`<img class="brand-glyph" alt="" width="32" height="32" src="${root+esc(src)}">`:icon(name==='game'?'Gamepad2':name==='glasses'?'Scan':'Newspaper',22);
  }
  const mapping=new Map();
  if(T.items.some(t=>!news.has(t.evidence)||t.members.some(id=>!index.has(id))||(t.updates||[]).some(u=>!news.has(u.ref)))){
    V.innerHTML='<p class="o-blank">前瞻数据暂不可用，请刷新后再试。</p>';
    return;
  }
  const topics=T.items.map(t=>{
    const entries=t.members.map(id=>index.get(id)).filter(Boolean);
    const lead=entries.find(r=>r.group==='leads'), plan=entries.find(r=>r.group==='agenda');
    const forecast=entries.find(r=>r.group==='forecasts'), review=entries.find(r=>r.group==='reviews');
    const track=[{ref:t.evidence,source:t.source},...(t.updates||[])].map(u=>({...u,n:news.get(u.ref)}));
    const base=track[0].n, latest=track.at(-1);
    const checks=entries.flatMap(r=>r.checks).sort((a,b)=>a.date.localeCompare(b.date));
    const row={...t,entries,base,track,latest,lead,forecast,plan,review,checks,
      brand:entries[0].brand,topic:entries[0].topic || base.category,
      roles:distinct(entries.flatMap(r=>r.roles||[])),vendor:base.vendor,
      updated:[latest.n.issue,checks.at(-1)?.date,forecast?.proposed].filter(Boolean).sort().at(-1)};
    for(const id of t.members)mapping.set(id,row);
    return row;
  });
  if(mapping.size!==index.size){
    V.innerHTML='<p class="o-blank">前瞻数据暂不可用，请刷新后再试。</p>';
    return;
  }
  for(const t of topics)mapping.set(t.id,t);
  const savedTopic = r=>saved.has(r.id)||r.members.some(id=>saved.has(id));
  const star = r=>btn('star',r.id,icon('Star',17),'plain-link star',`aria-label="${savedTopic(r)?'取消关注':'关注'} ${esc(r.base.product)}" aria-pressed="${savedTopic(r)}" title="${savedTopic(r)?'取消关注':'关注这条动向'}"`);
  const tabStates=new Map();
  let s,page,exportable=[],timer,rotateTimer,slide=0,paused=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const defaultSpan=target=>target==='forecasts'?'latest':'all';
  const startState=(target=page)=>({
    q:'',topics:[],source:'',stage:'',vendor:'',roles:[],scope:'',saved:false,modeFilter:'all',
    mode:'list',month:month(today),day:'',period:'',kind:'',span:defaultSpan(target),issue:'',
    expanded:false,categoriesOpen:false,pastOpen:false
  });
  const links=['q','source','stage','vendor','scope','kind','span','issue','period','day','month','mode','modeFilter'];
  function link(target=page,params=s,extra={}){
    const p=new URLSearchParams(),defaults=startState(target);
    for(const k of links)if(params[k]&&params[k]!==defaults[k])p.set(k,params[k]);
    for(const topic of params.topics)p.append('topic',topic==='AI + 游戏'?'games':topic);
    if(params.roles.length)p.set('roles',params.roles.join(','));
    if(params.saved)p.set('saved','1');
    // 旧的分类链接没有时间字段，按全部历史打开。新链接显式保留所选时间。
    if(target==='forecasts'&&p.size)p.set('span',params.span);
    for(const [k,v] of Object.entries(extra))if(v)p.set(k,v);
    return '#'+target+(p.size?'?'+p.toString():'');
  }
  const href = (r,html,cls='plain-link',focus='')=>`<a class="${cls}" href="${esc(link(page,s,{item:r.id,focus}))}" data-reader>${html}</a>`;
  const sectionLink = k=>esc(link(k,k===page?s:tabStates.get(k)?.state||startState(k)));
  function which(t){
    if(page==='agenda')return t.track[0];
    if(page==='leads')return t.track.filter(u=>!official(u.source)).at(-1);
    if(s.scope==='official')return t.track.filter(u=>official(u.source)).at(-1);
    return t.latest;
  }
  const dateSort=(a,b)=>b.updated.localeCompare(a.updated);
  function titleOf(t,u){
    if(u.ref!==t.evidence)return u.n.title;
    return t.review?.name||t.plan?.name||t.lead?.name||u.n.title;
  }
  function summaryOf(t,u){
    if(u.note)return u.note;
    return t.review?.note||t.plan?.note||t.lead?.note||u.n.change||u.n.body;
  }
  function overdue(t){
    return t.plan?.date&&(t.plan.end||t.plan.date)<today&&!done(t.plan)&&t.track.length===1;
  }
  const mainState = (t)=>{
    if(t.review)return '历史对照';
    if(t.forecast&&done(t.forecast))return last(t.forecast).result;
    if(t.track.length>1)return '有新进展';
    if(t.forecast || overdue(t))return '待确认';
    if(t.checks.length)return t.checks.at(-1).result;
    return '跟进中';
  };
  function pool(){
    return topics.filter(t=>{
      if(s.saved&&!savedTopic(t))return false;
      if(page==='agenda'&&!t.plan)return false;
      if(page==='leads'&&(!which(t)||t.review))return false;
      if(page==='reviews'&&!t.review&&!t.forecast&&!t.checks.length&&t.track.length===1&&!(t.plan?.date&&(t.plan.end||t.plan.date)<today))return false;
      if(s.scope==='official'&&(!which(t)||page==='agenda'&&!official(t.source)))return false;
      if(s.modeFilter==='recommended'&&!t.recommended)return false;
      return true;
    }).sort(dateSort);
  }
  const inWindow=(t,span=s.span,issue=s.issue)=>{
    if(page==='agenda')return true;
    if(issue)return t.updated===issue;
    if(span==='all')return true;
    const days=span==='latest'?1:Number(span);
    return t.updated<=T.asOf&&t.updated>=shift(T.asOf,1-days);
  };
  const inCategory=t=>!s.topics.length||s.topics.includes(t.topic);
  const matches=t=>{
    if(s.vendor&&s.vendor!==t.vendor||s.stage&&s.stage!==t.stage)return false;
    if(s.source&&s.source!==which(t).source)return false;
    if(s.roles.length&&!s.roles.some(role=>t.roles.includes(role)))return false;
    if(!s.q.trim())return true;
    const haystack=normalize([t.topic,t.vendor,t.stage,t.impact,...t.entries.flatMap(r=>[r.name,r.note,r.type,r.date,r.when]),
      ...t.track.flatMap(e=>[e.n.title,e.n.product,e.n.body,e.note])].join(' '));
    return normalize(s.q).split(' ').every(k=>haystack.includes(k));
  };
  function blank(msg){
    const widen=page!=='agenda'&&(s.span!=='all'||s.issue)&&pool().some(t=>matches(t)&&inCategory(t));
    return `<div class="o-blank">${esc(msg||'暂时没有符合条件的动向')}${widen?
      btn('span','all','查看全部历史','plain-link'):btn('reset','','重置筛选','plain-link')}</div>`;
  }
  const mobile=matchMedia('(max-width:46rem)');
  const filterBody=$('#filter-body'), sheet=$('#filter-sheet'), trigger=$('#more-filters-label');
  const categories=['大模型','视频生成','智能体','开发工具','AI + 游戏','智能硬件','3D 创作','办公应用','音频创作','企业智能体'];
  const stages=['研发中','内测中','即将发布','已发布','服务调整'];
  const ordered=(values,order)=>[...order.filter(v=>values.includes(v)),...distinct(values).filter(v=>!order.includes(v))];
  const advanced=$('#advanced'),categoryToggle=$('#more-categories');
  function setFilters(open,restore=false){
    trigger.setAttribute('aria-controls',mobile.matches?'filter-sheet':'filter-body');
    advanced.hidden=!open||mobile.matches;
    s.expanded=open;
    trigger.setAttribute('aria-expanded',String(open));
    filterBody.hidden=!open;
    if(open&&mobile.matches){
      if(!sheet.open){
        sheet.append(filterBody);
        sheet.showModal();
        $('#dismiss-filters').focus({preventScroll:true});
      }
    }else{
      if(sheet.open)sheet.close();
      if(filterBody.parentElement!==advanced)advanced.append(filterBody);
    }
    if(restore)trigger.focus({preventScroll:true});
  }
  function revealFilters(){
    const delta=$('#filter-heading').getBoundingClientRect().bottom-$('#outlook-heading').getBoundingClientRect().height;
    if(delta<0)window.scrollBy({top:delta,behavior:'instant'});
  }
  trigger.onclick=()=>{
    if(!s.expanded&&!mobile.matches)revealFilters();
    setFilters(!s.expanded);
  };
  $('#dismiss-filters').onclick=$('#apply-filters').onclick=()=>setFilters(false,true);
  sheet.oncancel=e=>{e.preventDefault();setFilters(false,true)};
  sheet.onclick=e=>{if(e.target===sheet)setFilters(false,true)};
  mobile.addEventListener('change',()=>{if(s){setFilters(false);fitCategories()}});
  categoryToggle.onclick=()=>{s.categoriesOpen=!s.categoriesOpen;fitCategories()};
  // 分段控件不替换 DOM，保留滑块动画、键盘焦点和移动触控响应。
  function segment(group,value){
    const buttons=[...group.querySelectorAll('button')];
    const index=buttons.findIndex(b=>b.dataset.value===value);
    group.style.setProperty('--slots',buttons.length);
    group.style.setProperty('--position',Math.max(0,index));
    group.classList.toggle('no-choice',index<0);
    buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)));
  }
  function appliedFilters(folded){
    const chips=[['q',s.q],['issue',s.issue],['vendor',s.vendor],['stage',s.stage],['source',s.source],
      ['scope',s.scope==='official'?'仅看官方':''],...s.roles.map(r=>['role',r])].filter(([,v])=>v);
    trigger.classList.toggle('has-values',chips.length>0);
    chips.push(...folded.map(v=>['topic',v]));
    $('#applied').hidden=!chips.length;
    $('#applied').innerHTML=chips.map(([key,v])=>btn(key==='topic'||key==='role'?key:'remove',key==='topic'||key==='role'?v:key,
      `<span>${esc(v)}</span>${icon('X',14)}`,'',`data-remove="${key}" aria-label="移除 ${esc(v)}"`)).join('');
    const reset=chips.length||s.topics.length||s.span!==defaultSpan(page);
    $('#clear-filters').hidden=!reset;
    $('#list-toolbar').hidden=!reset;
  }
  // 与 V2.1 一样，先测量整行，再为右侧独立的展开按钮留位。
  function fitCategories(){
    const group=$('#categories'),chips=[...$('#category-chips').children];
    if(!s||!chips.length)return;
    group.classList.add('measuring');
    for(const b of chips)b.hidden=false;
    categoryToggle.hidden=chips.at(-1).offsetTop===chips[0].offsetTop;
    group.classList.remove('measuring');
    const open=s.categoriesOpen&&!categoryToggle.hidden;
    categoryToggle.setAttribute('aria-expanded',String(open));
    categoryToggle.firstElementChild.textContent=open?'收起分类':'更多分类';
    const folded=[];
    if(!open&&!categoryToggle.hidden){
      const y=chips[0].offsetTop;
      for(const b of chips.filter(b=>b.offsetTop!==y)){
        b.hidden=true;
        if(s.topics.includes(b.dataset.value))folded.push(b.dataset.value);
      }
    }
    appliedFilters(folded);
  }
  let width;
  new ResizeObserver(([entry])=>{
    if(entry.contentRect.width===width)return;
    width=entry.contentRect.width;
    if(width)fitCategories();
  }).observe($('#filters'));
  function categoryRow(items){
    const counts=new Map();
    for(const t of items)counts.set(t.topic,(counts.get(t.topic)||0)+1);
    const opts=ordered([...counts.keys(),...s.topics],categories);
    $('#category-chips').innerHTML=['',...opts].map(topic=>{
      const n=topic?(counts.get(topic)||0):items.length;
      const active=topic?s.topics.includes(topic):!s.topics.length;
      return btn('topic',topic,`<span class="category-name"><span class="category-dot" aria-hidden="true"></span>${esc(topic||'全部分类')}</span>
        <span class="category-count">${n}</span>`,`category-button tone-${tone(topic)}`,
        `data-facet="topic" data-count="${n}" aria-pressed="${active}"`);
    }).join('');
    fitCategories();
  }
  function filters(items,facets){
    $('#sections').innerHTML=Object.entries(pages).map(([k,v])=>`<a href="${sectionLink(k)}" ${page===k?'aria-current="page"':''}>${v}</a>`).join('');
    $('#page-title').textContent=s.saved?'我的关注':page==='forecasts'?'最新动态':pages[page];
    $('#time-block').hidden=page==='agenda';
    $('#date-wrap').hidden=page==='agenda';
    segment($('#mode-picker'),s.modeFilter);
    segment($('#time-picker'),s.issue?'':s.span);
    const count=topics.filter(savedTopic).length;
    $('#n-saved').textContent=count?` ${count}`:'';
    $('#saved').setAttribute('aria-pressed',String(s.saved));
    const dates=distinct([...items.map(t=>t.updated),s.issue]).sort().reverse();
    $('#issue-filter').innerHTML='<option value="">全部日期</option>'+dates.map(v=>`<option value="${esc(v)}" ${s.issue===v?'selected':''}>${esc(v.replaceAll('-','.'))}</option>`).join('');
    if(Q.value!==s.q)Q.value=s.q;
    $('.clear-search').hidden=!s.q;
    const vendors=distinct([...items.map(t=>t.vendor),s.vendor]).sort((a,b)=>a.localeCompare(b,'zh-CN'));
    $('#vendor').innerHTML='<option value="">全部厂商</option>'+vendors.map(v=>`<option value="${esc(v)}" ${s.vendor===v?'selected':''}>${esc(v)}</option>`).join('');
    const row=(name,op,values)=>`<div class="filter-row" role="group" aria-label="${name}"><span>${name}</span><div>${
      values.map(([k,label])=>chip(op,k,label,op==='role'?(k?s.roles.includes(k):!s.roles.length):s[op]===k,'option-chip')).join('')}</div></div>`;
    const options=vs=>[['','全部'],...vs.map(x=>[x,x])];
    const sources=distinct([...items.map(t=>which(t).source),s.source]);
    $('#filter-rows').innerHTML=(page==='leads'?'':row('消息范围','scope',[['official','仅看官方']]))+
      row('消息来源','source',options(sources))+row('产品阶段','stage',options(stages))+
      row('阅读视角','role',[['','综合'],...roles.map(r=>[r,r])]);
    setFilters(s.expanded);
    categoryRow(facets);
  }

  // 首屏只使用归档提供的对应配图。尚无图时保留右侧重点列表。
  let highlights=[], featured=[];
  function carousel(){
    clearTimeout(rotateTimer);
    const box=$('#weekly-feature');
    if(!box||!featured.length)return;
    slide=(slide+featured.length)%featured.length;
    const t=featured[slide], u=which(t), n=u.n, figure=n.image;
    const pick=raw.weeklyFeatured?.items?.find(x=>x.eventId===n.id&&x.status==='active');
    const headline=pick?.headline||titleOf(t,u);
    const abstract=pick?.summary||summaryOf(t,u);
    const detail=esc(link(page,s,{item:t.id}));
    box.innerHTML=`<section>
      <div class="feature-heading"><div><h2>本周重点关注</h2></div>
      </div>
      <div class="feature-panel" role="region" aria-roledescription="轮播" aria-label="本周重点关注">
        <article class="feature-story" aria-live="${paused?'polite':'off'}">
          <a class="feature-media" href="${esc(link(page,s,{figure:n.id}))}" data-reader aria-label="查看${esc(n.product)}配图大图">
            <img src="${root+esc(figure.src)}" alt="${esc(figure.alt)}" fetchpriority="high">
            <span class="feature-image-label">${icon('Scan')}${esc(figure.label)}</span>
          </a>
          <div class="feature-meta"><span>${esc(t.topic)}</span><span>${esc(u.source)}</span></div>
          <div class="feature-copy"><h3><a href="${detail}" data-reader>${esc(headline)}</a></h3>
            <p>${esc(abstract)}</p>
            <div class="story-links"><a class="feature-primary" href="${detail}" data-reader>查看详情${icon('ArrowUpRight',16)}</a>${outside(n)}</div>
          </div>
        </article>
        ${featured.length>1?`<div class="feature-nav" role="group" aria-label="切换本周重点">
          <ol class="feature-tabs">${featured.map((t,i)=>`<li>${btn('slide',i,'','',`aria-pressed="${slide===i}" aria-label="第 ${i+1} 条" title="${esc(titleOf(t,which(t)))}"`)}</li>`).join('')}</ol>
          <span class="feature-position">${slide+1} / ${featured.length}</span>
          ${tool('turn','上一条重点','ChevronLeft','-1')}${tool('play',paused?'播放轮播':'暂停轮播',paused?'Play':'Pause')}${tool('turn','下一条重点','ChevronRight','1')}
        </div>`:''}
      </div></section>`;
    if(!paused&&featured.length>1){
      const next=()=>{
        if(document.hidden||panel.open||box.matches(':hover,:focus-within')){rotateTimer=setTimeout(next,1000);return}
        slide++;carousel();
      };
      rotateTimer=setTimeout(next,7000);
    }
  }
  function feature(items){
    const host=$('#brief-feature');
    clearTimeout(rotateTimer);
    host.hidden=page!=='forecasts'||s.saved||!items.length;
    if(host.hidden){host.innerHTML='';return}
    featured=items.filter(t=>which(t).n.image?.src&&t.recommended&&(t.updated>=shift(T.asOf,-6)||t.plan?.date>=today)).slice(0,5);
    highlights=items.filter(t=>!featured.includes(t)&&!t.review&&!overdue(t)).slice(0,3);
    host.classList.toggle('no-weekly',!featured.length||!highlights.length);
    host.innerHTML=`${featured.length?'<div id="weekly-feature"></div>':''}
      ${highlights.length?`<section class="today-section"><div class="feature-heading"><h2>最新动向</h2><div class="daily-tools">
        ${tool('copy','复制最新动向','Copy')}</div></div>
        <ol class="today-highlights">${highlights.map((t,i)=>{
          const u=which(t),name=titleOf(t,u);
          return `<li><a href="${esc(link(page,s,{item:t.id}))}" data-reader title="${esc(name)}">
            <span class="highlight-number">${String(i+1).padStart(2,'0')}</span>
            <span class="highlight-copy"><span class="highlight-meta">${glyph(t)}${esc(t.vendor)}<span>${esc(u.source)}</span></span>
            <strong>${esc(name)}</strong></span>${icon('ChevronRight')}</a></li>`;
        }).join('')}</ol></section>`:''}`;
    carousel();
  }
  function story(t,entry=null){
    const report=page==='reviews', inCal=page==='agenda', wind=page==='leads';
    const u=which(t),n=u.n;
    const title=entry?.name||titleOf(t,u);
    const update=t.track.length>1||t.checks.length>0;
    const stat=inCal?entry.type:report?mainState(t):overdue(t)?'待确认':t.review?'历史对照':'';
    const copy=entry?.note||(report&&t.checks.length&&s.scope!=='official'?t.checks.at(-1).note:summaryOf(t,u));
    const dateTag=inCal?range(entry):((report?t.updated:n.issue).replaceAll('-','.'));
    const thumb=n.image?`<figure class="story-figure story-thumb"><a href="${esc(link(page,s,{figure:n.id}))}" data-reader aria-label="查看配图"><img src="${root+esc(n.image.src)}" alt="${esc(n.image.alt)}"></a><figcaption>${esc(n.image.label)}</figcaption></figure>`:
      `<div class="event-mark tone-${tone(t.topic)}" aria-hidden="true">${glyph(t)}<span>${esc(n.product||t.vendor)}</span></div>`;
    const follow=wind&&t.windArchived?t.latest.note:'';
    return `<article class="story" data-item="${esc(entry?.id||t.id)}" data-topic-id="${esc(t.id)}">
      ${thumb}<div class="story-copy">
      <div class="story-meta">${tag(t.topic,tone(t.topic))}<span class="vendor-name">${esc(t.vendor)}</span>${sourceFlag(u.source)}
        <span class="story-date">${esc(dateTag)}</span>${stat?tag(stat,'slate'):''}${star(t)}</div>
      <h3>${href(t,esc(title),'',entry?.id||'')}</h3>
      <p class="excerpt">${esc(copy)}</p>
      ${follow?`<p class="topic-angle"><strong>最新进展</strong>${esc(follow)}</p>`:''}
      <div class="story-links">${href(t,'阅读全文','plain-link',entry?.id||'')}${product(n)}${outside(n,'原始来源')}${t.moreSource?outside({source:t.moreSource},'企业邀测报道'):''}
        ${!report&&!inCal&&update?href(t,'查看后续进展','plain-link','progress'):''}
      </div></div></article>`;
  }
  const progressOptions=[
      ['','全部进展',()=>true],
      ['recent','有新进展',t=>!t.review&&(t.track.length>1||t.checks.length)],
      ['pending','待确认',t=>t.forecast&&!done(t.forecast)||overdue(t)],
      ['result','已有结果',t=>t.forecast&&done(t.forecast)],
      ['history','历史对照',t=>!!t.review]
    ];
  const progressSelection=list=>list.filter((progressOptions.find(([k])=>k===s.kind)||progressOptions[0])[2]);
  function feed(list){
    let head='';
    if(page==='reviews'){
      head=`<div class="o-options">${progressOptions.map(([k,name])=>chip('kind',k,name,s.kind===k,'category-button')).join('')}</div>`;
      list=progressSelection(list);
    }
    $('#edition-count').textContent=list.length+' 条';
    if(!list.length)return head+blank(s.saved?'当前范围没有已关注的条目，点击星标即可关注。':s.kind==='result'?'暂无已确认结果。':'');
    const render=rows=>`<div class="story-list">${rows.map(t=>story(t)).join('')}</div>`;
    if(page!=='leads')return head+render(list);
    // 是否收起取决于旧说法有没有被实质进展替代，不由报道篇数决定。
    const pending=list.filter(t=>!t.windArchived), past=list.filter(t=>t.windArchived);
    const reveal=s.pastOpen||s.q.trim()||s.saved||!pending.length;
    return render(pending)+(past.length?`<details id="past-leads" ${reveal?'open':''}>
      <summary>${icon('ChevronDown',17)}已有后续的消息<span>${past.length}</span></summary>${render(past)}</details>`:'');
  }
  function calendarGrid(items,big){
    const start=s.month+'-01', offset=(date(start).getUTCDay()+6)%7;
    const n=new Date(Date.UTC(+start.slice(0,4),+start.slice(5,7),0)).getUTCDate();
    let html='';
    for(let i=0;i<Math.ceil((offset+n)/7)*7;i++){
      const d=shift(start,i-offset);
      if(month(d)!==s.month){html+='<span></span>';continue}
      const events=items.filter(r=>overlaps(r,d)), info=events.map(r=>r.name).join('、');
      html+=btn('day',d,`<span>${Number(d.slice(-2))}</span>${events.map(r=>`<small>${big?esc(r.name):''}</small>`).join('')}`,
        d===today?'o-today':'',`aria-label="${md(d,true)} ${esc(info||'无日程')}" title="${esc(info||md(d))}" aria-pressed="${s.day===d}"`);
    }
    return `<section class="o-month ${big?'o-big':''}">
      <div class="o-monthbar"><strong>${start.slice(0,4)} 年 ${+start.slice(5,7)} 月</strong>
        ${btn('step','-1',icon('ChevronLeft'),'icon-button','aria-label="上个月"')}${btn('now','','今天','plain-link')}${btn('step','1',icon('ChevronRight'),'icon-button','aria-label="下个月"')}</div>
      <div class="o-days">${Array.from('一二三四五六日',d=>`<b>${d}</b>`).join('')}${html}</div>
      <div class="o-legend"><span>发布预告</span></div>
    </section>`;
  }
  function schedule(topics){
    const rows=key=>topics.flatMap(t=>t.entries.filter(r=>r.group===key));
    const dated=rows('agenda').filter(r=>r.date);
    const fuzzy=rows('agenda').filter(r=>!r.date);
    const ordered=dated.sort((a,b)=>a.date.localeCompare(b.date));
    const sunday=shift(today,6-(date(today).getUTCDay()+6)%7);
    const past=r=>(r.end||r.date)<today;
    const upcoming=ordered.filter(r=>!past(r));
    const periods=[['','近期'],['today','今天'],['week','本周'],['7','未来 7 天'],['30','未来 30 天'],['past','已过期'],['fuzzy','时间待定']];
    const big=s.mode==='month';
    let list;
    if(s.day) list=ordered.filter(r=>overlaps(r,s.day));
    else if(big) list=ordered.filter(r=>month(r.date)<=s.month&&month(r.end||r.date)>=s.month);
    else if(s.period==='fuzzy') list=fuzzy;
    else if(s.period==='past') list=ordered.filter(r=>past(r));
    else if(s.period==='week') list=ordered.filter(r=>r.date<=sunday && (r.end||r.date)>=shift(sunday,-6));
    else if(s.period==='today') list=ordered.filter(r=>overlaps(r,today));
    else list=upcoming.filter(r=>!s.period||r.date<=shift(today,Number(s.period)-1));
    return {list,ordered,fuzzy,big,periods};
  }
  function calendar(items){
    const {list,ordered,fuzzy,big,periods}=schedule(items);
    exportable=list.filter(r=>r.group==='agenda'&&r.date);
    const menu=`<div class="o-options o-calhead">${chip('mode','list','时间轴',!big,'category-button')}${chip('mode','month','月历',big,'category-button')}
      ${btn('export','',icon('CalendarDays',16)+'导出日历','outline-link',exportable.length?'title="导出当前列表中有明确日期的预告"':'disabled title="没有可导出的预告"')}</div>`;
    $('#edition-count').textContent=list.length+' 条';
    return menu+
      (big?calendarGrid(ordered,true):`<div class="o-options o-periods">${periods.map(([k,v])=>chip('period',k,v+(k==='fuzzy'?' '+fuzzy.length:''),!s.day&&s.period===k,'category-button')).join('')}</div>`)+
      (s.day?`<div class="o-options">${md(s.day,true)}　${list.length} 项 ${btn('day','','取消日期','plain-link')}</div>`:'')+
      (list.length?`<div class="story-list">${list.map(r=>story(mapping.get(r.id),r)).join('')}</div>`:blank('这段时间暂无匹配的日程'));
  }
  function exportCalendar(events){
    if(!events.length) return;
    const text=str=>String(str).replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/([,;])/g,'\\$1');
    const stamp=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');
    const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Daily AI News//Outlook//ZH','CALSCALE:GREGORIAN'];
    for(const r of events){
      lines.push('BEGIN:VEVENT','UID:'+r.id+'@outlook.local','DTSTAMP:'+stamp,
        'DTSTART;VALUE=DATE:'+r.date.replaceAll('-',''),'DTEND;VALUE=DATE:'+shift(r.end||r.date,1).replaceAll('-',''),
        'SUMMARY:'+text(r.name),'DESCRIPTION:'+text(r.note),'END:VEVENT');
    }
    lines.push('END:VCALENDAR','');
    const enc=new TextEncoder();
    const body=lines.map(line=>{
      let n=0,out='';
      for(const ch of line){
        const bytes=enc.encode(ch).length;
        if(n+bytes>75){out+='\r\n ';n=1}
        n+=bytes; out+=ch;
      }
      return out;
    }).join('\r\n');
    const url=URL.createObjectURL(new Blob([body],{type:'text/calendar;charset=utf-8'}));
    const a=document.createElement('a');a.href=url;a.download='AI前瞻-'+today+'.ics';
    a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);
    toast('已导出 '+events.length+' 条明确日期的预告');
  }


  const section=(title,body)=>body?`<section><h3>${esc(title)}</h3>${body}</section>`:'';
  const prose=(title,body)=>body?section(title,`<p>${esc(body)}</p>`):'';
  function reference(id){
    const n=news.get(id);
    return `<div class="o-ref">${direct(id,n.title)}<div><span>${n.issue} 收录</span>${outside(n)||'<span>暂无外部原文链接</span>'}</div></div>`;
  }
  function timeline(t,only=false){
    const steps=t.track.filter(u=>!only||official(u.source)).map((u,i)=>`<li>
      <div class="story-meta"><time>${u.n.issue} 收录</time>${sourceFlag(u.source)}${u.n.eventDate?`<span>事件 ${esc(u.n.eventDate)}</span>`:''}</div>
      <p>${esc(u.note||u.n.body)}</p>
      <div class="story-links">${direct(u.ref)}${outside(u.n)||'<small>暂无外部原文链接</small>'}</div></li>`).join('');
    return `<ol class="history-steps">${steps}</ol>`;
  }
  function content(t,focus){
    const f=t.forecast, past=t.review, full=s.scope!=='official';
    const u=which(t)||t.latest,n=u.n, r=t.entries.find(x=>x.id===focus);
    const usePlan=r?.group==='agenda'&&(full||official(t.source));
    const headline=usePlan?r.name:titleOf(t,u);
    const details=full&&f?`<details class="analysis-block"><summary>${tag('编辑推测','slate')} ${esc(f.name)}</summary>
      <p class="detail-note">${esc(f.proposed)}${done(f)?' · '+esc(last(f).result):' · 尚未证实'}</p>
      <p>${esc(f.note)}</p>
      ${f.refs.map(reference).join('')}</details>`:'';
    const plans=t.entries.filter(x=>x.group==='agenda'&&(full||official(t.source))).map(a=>`<div class="plan-line"><strong>${esc(range(a))}</strong>
      <p>${esc(a.name)}</p><p>${esc(a.note)}</p>
      ${a.date?btn('one',a.id,icon('CalendarDays',15)+' 加入日历','plain-link'):''}</div>`).join('');
    const related=distinct(t.entries.flatMap(e=>e.related||[]).map(id=>mapping.get(id)))
      .filter(o=>o!==t&&(full||o.track.some(v=>official(v.source))));
    const checks=full?t.checks.map(c=>`<div class="o-check"><b>${esc(c.date)} · ${esc(c.result)}</b><p>${esc(c.note)}</p>
      ${c.refs.map(reference).join('')}</div>`).join(''):'';
    return `<div class="story-meta">${tag(t.topic,tone(t.topic))}<span>${esc(t.vendor)}</span>${sourceFlag(u.source)}${star(t)}</div>
      <h2 id="panel-title">${esc(headline)}</h2>
      <div class="story-links">${product(n)}${direct(u.ref,'对应日报')}${t.moreSource?outside({source:t.moreSource},'企业邀测报道'):''}${outside(n)||'<span>暂无外部原文链接</span>'}</div>
      ${prose(usePlan?'当时的计划':page==='leads'?'当时的说法':'已知信息',usePlan?r.note:t.moreSource?t.plan.note:u.note||n.body)}
      ${overdue(t)?'<p class="detail-note">原定日期已过，仍缺少足以确认实际结果的材料。</p>':''}
      ${prose('产品影响',t.impact)}
      <section id="progress"><h3>${full?'消息进展':'官方材料'}${past?' · 历史预告对照':''}</h3>${timeline(t,!full)}${checks}</section>
      ${full&&t.lead?prose('当时还有哪些问题',t.lead.note):''}
      ${section('发布安排',plans)}
      ${past&&full?prose('历史对照',past.plan+' '+past.note):''}
      ${!full?`<a class="plain-link" data-reader href="${esc(link('forecasts',startState('forecasts'),{item:t.id}))}">查看全部来源 ${icon('ChevronRight',15)}</a>`:''}
      ${section('此前的分析',details)}
      ${section('关联动向',related.map(other=>href(other,esc(titleOf(other,which(other)||other.latest))+icon('ChevronRight',15),'plain-link o-related')).join(''))}
      <div class="detail-links">${btn('share',t.id,icon('Copy',16)+'复制链接','outline-link')}${t.topic==='AI + 游戏'?`<a class="outline-link" href="${home}games">AI+游戏专题</a>`:''}</div>`;
  }
  function showOverlay(params){
    const figure=news.get(params.get('figure')), t=mapping.get(params.get('item'));
    if(!figure?.image&&!t){if(panel.open)panel.close();return}
    const notice=$('#notice');if(notice)document.body.append(notice);
    const image=figure?.image;
    const caption=image?'资讯配图':'动向详情';
    const inner=image?`<h2 id="panel-title">${esc(figure.product)} · ${esc(image.label)}</h2>
      <img class="large-image" src="${root+esc(image.src)}" alt="${esc(image.alt)}"><p>${esc(image.credit||image.alt)}</p>
      <a class="plain-link" href="${root+esc(image.src)}" target="_blank" rel="noopener">打开原图 ${icon('ArrowUpRight')}</a>`:content(t,params.get('focus'));
    panel.innerHTML=`<div class="dialog-bar">${history.state?.depth>1?btn('back','',icon('ChevronLeft',15)+'返回','plain-link'):''}
      <span>${caption}</span>${tool('close','关闭','X')}</div><div class="detail o-detail">${inner}</div>`;
    if(!panel.open)panel.showModal();
    panel.scrollTop=0;
    panel.querySelector('[data-op="close"]').focus({preventScroll:true});
    if(params.get('focus')==='progress'&&panel.querySelector('#progress'))panel.scrollTop=panel.querySelector('#progress').offsetTop-55;
  }
  function toast(msg){
    clearTimeout(timer);
    const el=$('#notice');
    (panel.open?panel:document.body).append(el);
    el.textContent=msg;el.hidden=false;
    timer=setTimeout(()=>el.hidden=true,2500);
  }
  async function copy(text){
    try{await navigator.clipboard.writeText(text);toast('已复制');return}catch{}
    const field=document.createElement('textarea');
    field.value=text;(panel.open?panel:document.body).append(field);field.select();
    let ok=false;
    try{ok=document.execCommand('copy')}catch{}
    if(ok){field.remove();toast('已复制')}
    else {field.className='copy-manual';field.setAttribute('aria-label','请手动复制');toast('已选中文字，请手动复制')}
  }


  $('#latest-date').textContent=T.asOf.replaceAll('-','.');
  function goMenu(open){
    $('#site-sidebar').classList.toggle('nav-open',open);
    $('#nav-toggle').setAttribute('aria-expanded',String(open));
    $('#nav-toggle').setAttribute('aria-label',open?'收起主导航':'展开主导航');
  }
  function draw(){
    const items=pool(), base=items.filter(t=>inWindow(t)&&matches(t));
    const list=base.filter(inCategory);
    const facets=page==='agenda'?schedule(base).list.map(r=>mapping.get(r.id))
      :page==='reviews'?progressSelection(base):base;
    // 推荐区展示全周精选；收录日期和分类只约束下方列表。
    feature(items);
    filters(items,facets);
    V.innerHTML=page==='agenda'?calendar(list):feed(list);
    const past=$('#past-leads');
    if(past)past.ontoggle=e=>{
      if(e.target.isConnected&&!s.q.trim()&&!s.saved)s.pastOpen=past.open;
    };
    $('#apply-filters').textContent=mobile.matches?'查看结果 · '+$('#edition-count').textContent:'收起筛选';
    document.title=pages[page]+' · AI 前瞻 · 每日 AI 资讯';
  }
  // 四栏在同一文档中切换。详情沿用当前栏目状态，返回时不重建列表。
  let seen='';
  history.scrollRestoration='manual';
  function sync(){
    if(seen===location.hash&&s)return;
    seen=location.hash;
    const [key,query]=location.hash.slice(1).split('?'),params=new URLSearchParams(query);
    if(key==='main-content'&&s)return;
    const nextPage=Object.hasOwn(pages,key)?key:'forecasts', next=startState(nextPage);
    for(const k of links)if(params.get(k))next[k]=params.get(k).slice(0,120);
    next.topics=distinct(params.getAll('topic').map(k=>k==='games'?'AI + 游戏':k)).filter(k=>topics.some(t=>t.topic===k));
    if(next.scope==='focus'){next.modeFilter='recommended';next.scope=''}
    if(next.modeFilter!=='recommended')next.modeFilter='all';
    if(!params.has('span')&&['topic','scope','roles','q','stage','vendor','source','saved','issue'].some(k=>params.has(k)))next.span='all';
    if(!['latest','7','30','90','all'].includes(next.span))next.span=defaultSpan(nextPage);
    if(nextPage==='agenda')next.span='all';
    if(nextPage==='agenda'||!topics.some(t=>t.updated===next.issue))next.issue='';
    if(nextPage===page&&s){
      next.categoriesOpen=s.categoriesOpen;
      next.expanded=s.expanded;
      next.pastOpen=s.pastOpen;
    }
    next.roles=(params.get('roles')||'').split(',').filter(r=>roles.includes(r));
    if(!/^(19|20|21)\d\d-(0[1-9]|1[0-2])$/.test(next.month))next.month=month(today);
    if(next.day&&(!/^(19|20|21)\d\d-\d\d-\d\d$/.test(next.day)||!isFinite(+date(next.day))||iso(date(next.day))!==next.day))next.day='';
    next.saved=params.has('saved');
    if(nextPage==='leads'&&next.scope==='official')next.scope='';
    if(!s||page!==nextPage||link(page,s)!==link(nextPage,next)){
      const switching=page&&page!==nextPage;
      if(switching)tabStates.set(page,{state:{...s,expanded:s.expanded&&!mobile.matches},top:window.scrollY,slide});
      const old=tabStates.get(nextPage);
      const restore=switching&&old&&link(nextPage,old.state)===link(nextPage,next);
      if(restore)Object.assign(next,{pastOpen:old.state.pastOpen,categoriesOpen:old.state.categoriesOpen,expanded:old.state.expanded&&!mobile.matches});
      page=nextPage;s=next;slide=restore?old.slide:0;
      draw();
      if(switching)window.scrollTo({top:restore?old.top:0,behavior:'instant'});
    }
    showOverlay(params);
  }
  const change=(props={},replace=false)=>{
    const pinned=$('#scope-strip').getBoundingClientRect().top<=$('#outlook-heading').getBoundingClientRect().height+1;
    Object.assign(s,props);
    seen=link();
    if(seen!==location.hash)history[replace?'replaceState':'pushState'](null,'',seen);
    const focused=document.activeElement;
    const row=focused.closest('#filter-rows,#category-chips,#scope');
    const scroll=$('.filter-fields').scrollTop;
    draw();
    $('.filter-fields').scrollTop=scroll;
    if(pinned&&!sheet.open)revealFilters();
    if(row)Array.from(row.querySelectorAll('[data-op]')).find(b=>
      b.dataset.op===focused.dataset.op&&b.dataset.value===focused.dataset.value)?.focus({preventScroll:true});
  };
  const overlay=(hash)=>{
    if(hash===location.hash)return;
    history.pushState({depth:(panel.open?history.state?.depth||0:0)+1},'',hash);
    sync();
  };
  function closeOverlay(){
    if(history.state?.depth)history.go(-history.state.depth);
    else {history.replaceState(null,'',link());seen='';sync()}
  }
  $('#nav-toggle').onclick=()=>goMenu(!$('#site-sidebar').classList.contains('nav-open'));
  $('#global-search').onsubmit=e=>{
    e.preventDefault();
    location.href=home+'knowledge?q='+enc($('#global-query').value.trim());
  };
  filterBody.addEventListener('change',e=>{
    if(e.target.dataset.select)change({[e.target.dataset.select]:e.target.value,expanded:true});
  });
  Q.oninput=e=>{if(!e.isComposing)change({q:Q.value,expanded:true},true)};
  Q.oncompositionend=()=>change({q:Q.value,expanded:true},true);
  document.addEventListener('click',e=>{
    const a=e.target.closest('a');
    if(a&&a.getAttribute('href')?.startsWith('#')&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey){
      if(a.classList.contains('skip-link')){e.preventDefault();$('#main-content').focus();return}
      e.preventDefault();
      if(a.hasAttribute('data-reader')){overlay(a.hash);return}
      goMenu(false);
      if(location.hash!==a.hash){history.pushState(null,'',a.hash);sync()}
      else {seen='';sync()}
      if(a.closest('#site-nav'))window.scrollTo({top:0,behavior:'instant'});
      return;
    }
    const b=e.target.closest('[data-op]');
    if(!b)return;
    const {op,value:v}=b.dataset;
    switch(op){
      case 'close':return closeOverlay();
      case 'back':return history.back();
      case 'share':return copy(location.href);
      case 'copy':return copy('AI 前瞻 · 最新动向 '+T.asOf+'\n'+highlights.map((t,i)=>{
        const u=which(t);return `${i+1}. ${titleOf(t,u)}（${u.source}）\n${u.n.source||'站内归档 '+u.ref}`;
      }).join('\n'));
      case 'star':{
        const t=mapping.get(v),add=!savedTopic(t);
        if(add)saved.add(t.id);else for(const id of [t.id,...t.members])saved.delete(id);
        let stored=true;try{localStorage.setItem(key,JSON.stringify([...saved]))}catch{stored=false}
        draw();
        if(panel.open)b.outerHTML=star(t);
        toast((add?'已关注':'已取消关注')+(stored?'':'，仅在本次有效'));return;
      }
      case 'slide':case 'turn':case 'play':{
        if(op==='play')paused=!paused;
        else slide=op==='turn'?slide+Number(v):Number(v);
        carousel();
        if(e.detail===0)$(`#weekly-feature [data-op="${op}"][data-value="${v}"]`)?.focus({preventScroll:true});
        return;
      }
      case 'reset':return change({...startState(),expanded:s.expanded,modeFilter:s.modeFilter});
      case 'resetMore':return change({q:'',vendor:'',issue:'',roles:[],source:'',scope:'',stage:''});
      case 'saved':return change({saved:!s.saved});
      case 'clear':Q.focus();return change({q:'',expanded:true});
      case 'topic':return change({topics:!v?[]:s.topics.includes(v)?s.topics.filter(k=>k!==v):[...s.topics,v]});
      case 'span':return change({span:v,issue:''});
      case 'modeFilter':case 'source':case 'stage':return change({[op]:v});
      case 'remove':return change({[v]:''});
      case 'scope':return change({scope:s.scope===v?'':v,source:''});
      case 'role':return change({roles:!v?[]:s.roles.includes(v)?s.roles.filter(r=>r!==v):[...s.roles,v]});
      case 'kind':return change({kind:v});
      case 'period':return change({period:v,day:''});
      case 'mode':return change({mode:v,day:'',period:''});
      case 'step':{
        const d=date(s.month+'-01');d.setUTCMonth(d.getUTCMonth()+Number(v));
        return change({month:month(iso(d)),day:''});
      }
      case 'day':return change({day:s.day===v?'':v,period:''});
      case 'now':return change({month:month(today),day:today,period:''});
      case 'export':return exportCalendar(exportable);
      case 'one':return exportCalendar([index.get(v)]);
    }
  });
  panel.oncancel=e=>{e.preventDefault();closeOverlay()};
  panel.onclick=e=>{
    if(e.target!==panel)return;
    const r=panel.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeOverlay();
  };
  panel.onclose=()=>{
    const notice=$('#notice');if(notice){notice.hidden=true;document.body.append(notice)}
  };
  document.addEventListener('keydown',e=>{
    if(panel.open||e.ctrlKey||e.metaKey||e.altKey)return;
    const picker=e.target.closest('#scope-strip .mode-picker');
    if(picker&&['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){
      const buttons=[...picker.querySelectorAll('button')],delta=e.key==='ArrowLeft'?-1:1;
      const next=buttons[e.key==='Home'?0:e.key==='End'?buttons.length-1:
        (buttons.indexOf(e.target)+delta+buttons.length)%buttons.length];
      e.preventDefault();
      next.focus({preventScroll:true});
      next.click();
      return;
    }
    if(e.key==='/'&&!e.target.matches('input,textarea,select')){
      e.preventDefault();setFilters(true);Q.focus();
    }
    if(e.key==='Escape'&&!sheet.open){goMenu(false);if(s.expanded)setFilters(false,true)}
  });
  window.addEventListener('hashchange',sync);
  window.addEventListener('popstate',sync);
  function updateDay(){
    const now=dayNow();
    if(today===now)return;
    if(s.month===month(today)&&!s.day)s.month=month(now);
    today=now;draw();
  }
  document.addEventListener('visibilitychange',updateDay);
  setInterval(updateDay,60000);
  sync();

})();
