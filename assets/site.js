'use strict';

const $ = id => document.getElementById(id);
const data = window.DAILY_NEWS;
const icons = {...window.NEWS_ICONS,...window.GAME_ICONS.glyphs};
const issueMap = new Map(data.issues.map(issue => [issue.date, issue]));
const latestIssue = data.issues[0];
const archiveMonths = new Set(data.issues.map(issue => issue.date.slice(0, 7)));
const eventMap = new Map(data.news.map(item => [item.id, item]));
const gameTopic = data.gameTopic;
const monitorCatalog = data.monitorCatalog;
const gameTabs = {all:'全部动态', featured:'重点推荐', dossiers:'竞品案例'};
const catMap = new Map(data.categories.map(category => [category.id, category]));
const asset = path => esc(path);
const vendorNames = new Map();
const collator = new Intl.Collator('zh-CN', {sensitivity: 'base', numeric: true});
const dateLabel = day => Number(day.slice(5, 7)) + '月' + Number(day.slice(8, 10)) + '日';
const fullDate = day => day.replaceAll('-', '.');
const normalize = text => text.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
const modelKey = text => normalize(text).replace(/[\s\p{Pd}_]+/gu, '');
const editorial = data.editorial || {};
const branding = data.branding || {companies:{}, products:{}, icons:{}};
const nameIndex = names => new Map(Object.entries(names || {}).map(([name, value]) => [normalize(name), value]));
const vendorMarks = nameIndex(branding.vendorNames);
const productMarks = nameIndex(Object.fromEntries(Object.entries(branding.productNames || {})
  .map(([vendor, names]) => [vendor, nameIndex(names)])));
const edition = data.edition;
const weekly = data.weeklyFeatured || {items:[]};
const recommendations = new Set([...edition.ids, ...(editorial.recommendedEvents || []),
  ...weekly.items.filter(pick => pick.status !== 'withdrawn').map(pick => pick.eventId)]);
const reviewKinds = {'hands-on':'第三方实测', official:'官方资料', research:'研究资料', self:'自有实测'};
const reviews = (editorial.reviews || []).slice().sort((a, b) => b.date.localeCompare(a.date));
const profiles = new Map();
const aliases = new Map();
const PAGE_SIZE = 24;
const views = {
  brief: ['最新动态', ''],
  ...(gameTopic ? {games:['AI+游戏', '游戏研发与产品观察']} : {}),
  news: ['最新动态', ''],
  capital: ['融资与并购', '产业动态'],
  products: ['产品与项目', '公司、模型与产品'],
  cases: ['应用案例', '产品示例与实测'],
  reviews: ['测评与调研', '原文与实测资料'],
  people: ['团队与人物', '产业动态'],
  watch: ['来源与账号', '公开信源'],
  concepts: ['技术与趋势', '研究参考'],
  plan: ['应用与评估', '研究参考'],
  knowledge: ['知识库', '站内索引'],
  ask: ['问知识库', '本站资料检索'],
  archive: ['日报归档', '历史期次'],
};
const onFeed = view => view === 'brief' || view === 'news';
const collections = {
  capital: item => /融资|并购|收购|股权交易|私募|招股|IPO|要约|获投/i.test(item.title),
  cases: item => data.caseEvents.includes(item.id) || item.category === 'AI玩法-案例库',
  people: item => /离职|卸任|辞任|出任|任命|高管变动|CEO.{0,6}交接|加入.{0,8}(团队|实验室)/i.test(item.title),
  concepts: item => /基准|白皮书|论文|研究报告|评测框架|风险管理|安全榜|技术报告|架构详解/i.test(item.title),
};
const posterNames = {illustrated:'清新插画版', professional:'蓝绿专业版', 'page-1':'第 1 张', 'page-2':'第 2 张', 'page-3':'第 3 张', 'page-4':'第 4 张'};
const filterKeys = ['q', 'issue', 'category', 'vendor', 'product', 'mode', 'span', 'month', 'catalog', 'profile', 'version', 'kind',
  'gameTab', 'gameTrack', 'gameRole', 'sourceGroup', 'page'];
let state, previousHash, readerOpener, currentOverlay;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const shanghaiCalendar = new Intl.DateTimeFormat('en-CA', {
  timeZone:'Asia/Shanghai', year:'numeric', month:'2-digit', day:'2-digit',
});
let featureIndex = 0, featureDay = '', featurePaused = reducedMotion.matches;

function registerCompany(entry, watched = false) {
  const profile = {...entry, key:'company:' + entry.id, kind:'company', watched, rows:[], products:new Set()};
  profiles.set(profile.key, profile);
  vendorNames.set(normalize(entry.name), entry.name);
  for (const name of [entry.name, ...(entry.aliases || [])]) aliases.set(normalize(name), profile);
  return profile;
}

const focusCompanies = (editorial.companies || []).map(entry => registerCompany(entry, true));
const focusProducts = (editorial.products || []).map(entry => {
  const profile = {...entry, key:'product:' + entry.id, kind:'product', watched:true,
    owner:profiles.get('company:' + entry.company), rows:[]};
  profiles.set(profile.key, profile);
  profile.owner.products.add(profile);
  return profile;
});
const productMatches = focusProducts.map(profile => ({
  profile, aliases:profile.aliases.map(modelKey), prefixes:profile.prefixes.map(modelKey),
}));

for (const item of data.news) {
  const companies = Array.from(new Set(item.vendor.split(/\s+\/\s+|、/).map(name => name.trim()).filter(Boolean)
    .map(name => aliases.get(normalize(name)) || registerCompany({id:'archive:' + normalize(name), name}))));
  item.vendors = companies.map(company => normalize(company.name));
  for (const company of companies) company.rows.push(item);

  const parts = [item.product, ...item.product.split(/\s+\/\s+|、|；/)].map(modelKey).filter(Boolean);
  item.products = productMatches.filter(({profile, aliases, prefixes}) => companies.includes(profile.owner)
    && parts.some(part => aliases.includes(part) || prefixes.some(prefix => part.startsWith(prefix))))
    .map(match => match.profile);
  if (!item.products.length && item.product) {
    const owner = companies[0] || null;
    const key = 'product:archive:' + (owner?.id || '') + ':' + normalize(item.product);
    if (!profiles.has(key)) profiles.set(key, {key, kind:'product', name:item.product, owner, rows:[]});
    item.products = [profiles.get(key)];
  }
  for (const product of item.products) {
    product.rows.push(item);
    product.owner?.products.add(product);
  }
  item.searchText = normalize([item.title, item.body, item.vendor, item.product, item.category,
    catMap.get(item.category).label, ...companies.flatMap(company => [company.name, ...(company.aliases || [])]),
    ...item.products.map(product => product.name)].join(' '));
}
const gameVendors = new Map();
for (const item of gameTopic?.localEvents || []) {
  item.vendors = [normalize(item.vendor)];
  item.products = [];
  item.searchText = normalize([item.title, item.body, item.vendor, item.product, item.category].join(' '));
  eventMap.set(item.id, item);
}
for (const row of gameTopic?.entries || []) {
  const item = eventMap.get(row.id);
  for (const key of item.vendors) gameVendors.set(key,vendorNames.get(key) || item.vendor);
}
const products = new Set(data.news.map(item => item.product).filter(Boolean));
// Keep curated order; only replace removed picks with approved items from this edition.
const highlightPool = new Set([
  ...edition.ids,
  ...weeklyItems(edition.date).map(pick => pick.eventId),
  ...(gameTopic?.entries || []).filter(row => row.featured && !row.caseStudy).map(row => row.id),
  ...(editorial.recommendedEvents || []),
]);
const highlights = [...highlightPool].map(id => eventMap.get(id))
  .filter(item => item?.issue === edition.date &&
    !item.vendors.some(v => aliases.get(v)?.id === 'tencent' || /^(腾讯|tencent\b)/i.test(v)))
  .slice(0, edition.ids.length);
for (const item of highlights) recommendations.add(item.id);

function highlightDigest() {
  const lines = ['每日 AI 资讯 · ' + edition.date, '今日重点'];
  highlights.forEach((item, i) => {
    lines.push('', (i + 1) + '. ' + item.title, item.change || item.body.split(/(?<=[。！？])/, 1)[0]);
    if (item.source) lines.push(item.source);
  });
  return lines.join('\n') + '\n';
}

const allProducts = Array.from(profiles.values()).filter(entry => entry.kind === 'product').sort((a, b) =>
  (b.rows[0]?.issue || '').localeCompare(a.rows[0]?.issue || '') || collator.compare(a.name, b.name));

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);
}

function icon(name) {
  if (!icons[name]) return '';
  const paths = icons[name].map(([tag, attrs]) =>
    '<' + tag + ' ' + Object.entries(attrs).map(([key, value]) => key + '="' + esc(value) + '"').join(' ') + '></' + tag + '>'
  ).join('');
  return '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + paths + '</svg>';
}

function route(view, fields = {}) {
  const params = new URLSearchParams();
  for (const key of [...filterKeys, 'event', 'poster', 'figure']) {
    const value = fields[key];
    if (Array.isArray(value)) {
      for (const id of value) params.append(key,id);
    } else if (value && !(key === 'page' && value === 1)) params.set(key, value);
  }
  return '#' + view + (params.size ? '?' + params : '');
}

function currentRoute() {
  const [requestedView, search] = location.hash.slice(1).split('?');
  const params = new URLSearchParams(search || '');
  const find = (key, registry) => registry.has(params.get(key)) ? params.get(key) : '';
  const selections = (key, valid) => [...new Set(params.getAll(key).filter(valid))];
  const view = Object.hasOwn(views, requestedView) ? requestedView : monitorCatalog ? 'games' : 'brief';
  const requestedVendor = params.get('vendor') || '';
  const vendor = normalize(aliases.get(normalize(requestedVendor))?.name || requestedVendor);
  const entry = profiles.get(params.get('profile'));
  const profile = view === 'products' || (view === 'reviews' && entry?.kind === 'product') ? entry?.key || '' : '';
  const legacyFilter = ['issue','category','vendor','product','q'].some(key => params.has(key));
  // Older filtered links have no mode and should still show every match.
  const requestedMode = params.get('mode') ?? (legacyFilter ? 'all' : 'recommended');
  const gameFilter = legacyFilter || params.has('gameTrack') || params.has('gameRole');
  const requestedTab = params.get('gameTab') ?? (gameFilter ? 'all' : 'featured');
  const page = Number(params.get('page'));
  return {
    view,
    q: (params.get('q') || '').slice(0, 160),
    issue: find('issue', issueMap),
    category: selections('category', id => catMap.has(id)),
    vendor: (view === 'games' ? gameVendors : vendorNames).has(vendor) ? vendor : '',
    product: find('product', products),
    mode: !onFeed(view) ? '' : requestedMode === 'highlights' || requestedMode === 'recommended' ? 'recommended'
      : 'all',
    span: !onFeed(view) && view !== 'games' ? '' : ['latest','7','30','all'].includes(params.get('span')) ? params.get('span')
      : view === 'games' ? '7' : view === 'news' || legacyFilter ? 'all' : 'latest',
    month: find('month', archiveMonths),
    catalog: view === 'products' && (params.get('catalog') === 'all' || vendor) ? 'all' : '',
    profile,
    version: view === 'products' && entry?.kind === 'product'
      && entry.rows.some(row => row.product === params.get('version')) ? params.get('version') : '',
    kind: view === 'reviews' && Object.hasOwn(reviewKinds, params.get('kind')) ? params.get('kind') : '',
    gameTab: view === 'games' ? Object.hasOwn(gameTabs, requestedTab) ? requestedTab : 'all' : '',
    gameTrack: view === 'games' ? selections('gameTrack', id => Object.hasOwn(gameAreas,id) || id === 'pipeline') : [],
    gameRole: view === 'games' ? selections('gameRole', id => gameRoles.includes(id)) : [],
    sourceGroup: view === 'watch' && Object.hasOwn(monitorCatalog?.groups || {}, params.get('sourceGroup')) ? params.get('sourceGroup') : '',
    page: Number.isInteger(page) && page > 0 && page <= 100 ? page : 1,
    event: find('event', eventMap),
    poster: params.get('poster') || '',
    figure: find('figure', eventMap),
  };
}

function change(view, fields, options = {}) {
  const hash = route(view, fields);
  if (hash !== location.hash) {
    const method = options.replace ? 'replaceState' : 'pushState';
    history[method](null, '', hash);
  }
  sync();
}

function revealFilterPanel() {
  const offset = $('scope-strip').previousElementSibling.getBoundingClientRect().bottom;
  if (offset < 0) window.scrollBy(0, offset);
}

function setFilters(patch, replace = false) {
  const bar = $('scope-strip');
  const pinned = !bar.hidden && !patch.page && bar.getBoundingClientRect().top <= 0;
  change(state.view, {...state, page:1, ...patch, event:'', poster:'', figure:''}, {replace});
  if (pinned && !$('filter-sheet').open) revealFilterPanel();
}

function option(value, label) {
  return `<option value="${esc(value)}">${esc(label)}</option>`;
}

function issueRoute(day) { return route('news', {issue:day, mode:'all'}); }
function eventRoute(event) { return route(state.view, {...state, event:event.id, poster:'', figure:''}); }
function profileRoute(profile) {
  const origin = state?.view === 'products' && !state.profile ? {catalog:state.catalog, vendor:state.vendor, q:state.q} : {};
  return route('products', {...origin, profile:profile.key});
}
function posterRoute(issue, kind) { return route(state.view, {...state, event:'', poster:issue.date + ':' + kind, figure:''}); }
function figureRoute(item) { return route(state.view, {...state, event:'', poster:'', figure:item.id}); }
function time(day, long = false) {
  return `<time datetime="${day}">${long ? fullDate(day) : dateLabel(day)}</time>`;
}

function queried(text) {
  const haystack = normalize(text);
  return normalize(state.q).split(' ').every(term => haystack.includes(term));
}

const collected = item => item.issue || item.collectedOn;
function inTimeRange(item, span, issue) {
  const day = collected(item);
  if (issue) return day === issue;
  if (!span || span === 'all') return true;
  if (span === 'latest') return day === latestIssue.date;
  const elapsed = Date.parse(latestIssue.date) - Date.parse(day);
  return elapsed >= 0 && elapsed < Number(span) * 86400000;
}

function matches(item, {category = state.category, issue = state.issue, span = state.span, mode = state.mode} = {}) {
  if (issue && item.issue !== issue) return false;
  if (state.vendor && !item.vendors.includes(state.vendor)) return false;
  return inTimeRange(item, span, issue)
    && (!category.length || category.includes(item.category))
    && (!state.product || item.product === state.product)
    && (mode !== 'recommended' || recommendations.has(item.id))
    && queried(item.searchText);
}

function externalLink(url, label) {
  return url && /^https?:\/\//i.test(url)
    ? `<a class="plain-link source-link" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${icon('Link2')}${esc(label)}</a>` : '';
}

function sourceLink(item) {
  if (!item.source) return '';
  const url = new URL(item.source);
  return externalLink(url.href, url.pathname === '/' && !url.search ? '官网入口' : '查看来源');
}

function gameSourceLink(item, topic) {
  const source = item.source || topic.evidence;
  if (!source) return '';
  const url = new URL(source);
  if (url.hostname !== 'github.com' || url.protocol !== 'https:') {
    return item.source ? sourceLink(item) : externalLink(source,'补充来源');
  }
  const [,owner,repo,section] = url.pathname.split('/');
  const type = {releases:'版本',commit:'提交',pull:'合并请求',issues:'议题'}[section] || '仓库';
  return `<a class="plain-link source-link repo-link" href="${esc(url.href)}" target="_blank"
    rel="noopener noreferrer" title="${esc(owner + '/' + repo)}">${brandGlyph(branding.icons.github)}GitHub ${type}</a>`;
}

function meta(item, includeDate = false, featured = recommendations.has(item.id)) {
  const category = catMap.get(item.category);
  return `<div class="story-meta">
    <span class="category-label tone-${category.tone}">${esc(item.category)}</span>
    ${item.vendor ? `<span class="vendor-name">${esc(item.vendor)}</span>` : ''}
    ${includeDate && item.eventDate ? `<span class="story-date">事件 ${time(item.eventDate, true)}</span>` : ''}
    ${includeDate ? `<span class="story-date">${time(item.collectedOn || item.issue, true)} 收录</span>` : ''}
    ${includeDate && featured ? '<span class="highlight-label">重点推荐</span>' : ''}
  </div>`;
}

function newsRow(item, topic) {
  const detail = esc(eventRoute(item));
  return `<article class="story" data-event-id="${item.id}">
    ${eventVisual(item,topic)}
    <div class="story-copy">
      ${meta(item, true, topic?.featured)}
      <h3><a href="${detail}" data-overlay>${esc(item.title)}</a></h3>
      <p class="excerpt">${esc(item.change || item.body.replace(/\s+/g, ' '))}</p>
      ${topic ? `<p class="topic-angle"><strong>${esc(gameTopic.tracks[topic.track])}</strong> ${esc(topic.angle)}</p>` : ''}
      <div class="story-links">
        <a class="plain-link" href="${detail}" data-overlay>阅读全文</a>
        ${item.products.filter(product => product.key !== state.profile).map(product =>
          `<a class="plain-link" href="${esc(profileRoute(product))}">${esc(product.name)}档案</a>`).join('')}
        ${topic ? gameSourceLink(item,topic) : sourceLink(item)}
      </div>
    </div>
  </article>`;
}

function emptyState(noun = '资讯', alternative = '') {
  return `<div class="no-results">
    <h2>未找到匹配的${noun}</h2>
    <button class="text-button" type="button" data-reset>清除筛选</button>
    ${alternative}
  </div>`;
}

function moreButton(total) {
  const remaining = total - state.page * PAGE_SIZE;
  return remaining > 0 ? `<div class="list-more"><button class="outline-link" type="button" data-more>加载更多 <span>${remaining}</span></button></div>` : '';
}

function renderNews(rows) {
  return rows.length ? `<div class="story-list">${rows.slice(0, state.page * PAGE_SIZE).map(item => newsRow(item)).join('')}</div>${moreButton(rows.length)}` : emptyState();
}

function storyFigure(item, compact = false) {
  const figure = item.image;
  if (!figure) return '';
  const path = asset(figure.src);
  return `<figure class="story-figure${compact ? ' story-thumb' : ''}">
    <a href="${path}" target="_blank" rel="noopener noreferrer" aria-label="查看${esc(item.product)}配图大图">
      <img src="${path}" alt="${esc(figure.alt)}" loading="lazy" decoding="async">
    </a>
    ${compact ? '' : '<figcaption>' + esc(imageCredit(figure)) + '</figcaption>'}
  </figure>`;
}

function profileBrand(entry) {
  if (!entry) return undefined;
  const company = entry.kind === 'product' ? entry.owner : entry;
  const companyKey = normalize(company?.name || '');
  const mark = branding.companies[company?.id] || vendorMarks.get(companyKey);
  const key = entry.kind === 'product'
    ? branding.products[entry.id] || productMarks.get(companyKey)?.get(normalize(entry.name)) || mark
    : mark;
  return branding.icons[key];
}

function brandGlyph(mark) {
  return mark ? `<img class="brand-glyph" src="${mark.localSrc ? esc(mark.localSrc) : asset(mark.src)}" title="${esc(mark.label)}"
    alt="" aria-hidden="true" width="32" height="32" loading="lazy" decoding="async">` : '';
}

function eventBrand(item) {
  const productKey = item.vendors.map(vendor => productMarks.get(vendor)?.get(normalize(item.product))).find(Boolean);
  return branding.icons[productKey] || item.products.map(profileBrand).find(Boolean)
    || item.vendors.map(vendor => profileBrand(aliases.get(vendor))).find(Boolean);
}

// Only match the publisher, never an engine named by an independent plugin.
const gameBrands = new Map(Object.entries({
  'unity':'unity', 'epic games':'epicgames', '米哈游':'mihoyo', 'mihoyo':'mihoyo',
  'roblox':'roblox', '哔哩哔哩':'bilibili', '网易':'netease', '网易游戏':'netease',
  '游族网络':'yoozoo', 'xogot':'xogot', '完美世界':'perfectworld', 'tripo ai':'tripo',
  'hyper3d':'hyper3d', '昆仑万维':'kunlun',
}));
function gameBrand(item) {
  const {brands} = window.GAME_ICONS;
  const vendor = item.vendors[0];
  const product = item.product;
  if (vendor === '腾讯') {
    if (/^(Hy World|Hy Image|Hy3D|混元)/i.test(product)) return branding.icons.hunyuan;
    if (['LAP','Kubee'].includes(product)) return brands.lightspeed;
    if (product === '鹅次元') return brands.eciyuan;
  }
  if (vendor === 'roblox' && /Studio/.test(product)) return brands.robloxstudio;
  if (vendor === 'epic games' && /Unreal Engine/.test(product)) return brands.unrealengine;
  if (vendor === '谷歌' && /^Gemini\b/i.test(product)) return branding.icons.gemini;
  if (vendor === 'clockgrove' && product === 'Assetgrove') return brands.assetgrove;
  return brands[item.vendors.map(name => gameBrands.get(name)).find(Boolean)] || eventBrand(item);
}

// A tool's function is distinct from its brand. Small projects without a verified
// logo get a Lucide pictogram, not their host's logo or a developer avatar.
const toolSymbols = new Map();
for (const [tone,group] of Object.entries({
  teal: {
    'Pocket NPC':'MessageCircleMore', 'GameCrewKit':'UsersRound', '朝堂':'Landmark',
    '谎言协议':'Dices', 'Scam With Your Friends':'Drama', 'Game Loop Studio':'Workflow',
    'PlayDreams Harness':'Palette', 'GameAssetPipeline':'PackageCheck', 'game-assets':'Copyright',
  },
  blue: {
    'RavenLink':'ScanEye', 'Godot Godmode':'MonitorPlay', 'MCP Unity':'Plug',
    'Unity MCP Tools':'ShieldCheck', 'BlondieMCP':'ScanSearch', 'Unity-MCP':'SquareTerminal',
    'Unity MCP':'Waypoints', 'KenseiUnityMCP':'MonitorCheck', 'Unity Agent Toolkit':'Network',
    'Godot MCP Extended':'Puzzle', 'UAIP Codex Plugin':'CodeXml', 'WASD Engine':'Gamepad2',
    'Unity Mobile Game Studio':'Smartphone', 'DS-UE-Workflow-plugin':'Blocks', 'ECU':'MonitorCog',
  },
  apricot: {
    'gua':'MonitorCheck', 'game-qa-kit':'Camera', 'godot-qa-mcp':'BugPlay', 'BallBench':'Target',
    'unity-lens':'ScanSearch', 'indie-creator-skills':'CloudUpload', 'SPGP':'ShieldAlert',
    'Roblox Place Analyst':'ChartNoAxesCombined', 'Studio Toolkit':'ListChecks',
    '2026中国游戏产业AI发展报告':'FileChartColumn', 'Due or Dine':'Network',
  },
  violet: {
    '3AGameFactory':'WandSparkles', 'MotionWeave':'Bone', '如意动作引擎':'PersonStanding',
    'MotionAI-Unity':'Activity', '3D Motion Loop Skills':'Film', 'DrakeMesh':'Box',
    'POP AI GAME STUDIO':'Joystick', 'SpriteCanvas CLI':'Grid2X2', 'Sparkfold':'Sparkles',
    'woora':'Bone', 'Multi-Engine Game Translator':'Languages', 'SkillAudio':'AudioLines',
    '游戏本地化与运营服务':'Languages',
  },
})) {
  for (const [product,name] of Object.entries(group)) toolSymbols.set(normalize(product),{tone,name});
}
const defaultSymbols = {
  devtools:'Blocks', 'npc-business':'MessagesSquare', mesh:'Boxes',
  companions:'Bot', worlds:'Globe', checks:'ClipboardCheck',
};

function gameVisual(item, topic) {
  const mark = gameBrand(item);
  const tool = toolSymbols.get(normalize(item.product));
  const label = item.product || item.vendor;
  const displayName = esc(label).replace(/(?<=[a-z])(?=[A-Z])|(?<=[A-Z])(?=[A-Z][a-z])/g, '<wbr>');
  const symbol = tool?.name || defaultSymbols[topic.dossier] || 'Gamepad2';
  const tone = mark ? 'brand' : tool?.tone || 'blue';
  const kind = mark ? '品牌标识：' + mark.label : '用途图标：' + (tool ? label : gameTopic.tracks[topic.track]);
  return `<div class="event-mark game-mark game-mark-${tone}" title="${esc(kind)}" aria-hidden="true">
    ${mark ? brandGlyph(mark) : icon(symbol)}<span>${displayName}</span>
  </div>`;
}

function eventVisual(item, topic) {
  if (item.image) return storyFigure(item, true);
  if (topic) return gameVisual(item,topic);
  const category = catMap.get(item.category);
  const label = item.product || item.vendor || category.label;
  const mark = eventBrand(item);
  return `<div class="event-mark tone-${category.tone}" aria-hidden="true">${brandGlyph(mark) || icon('Newspaper')}<span>${esc(label)}</span></div>`;
}

function iconControl(name, title, attributes) {
  return `<button class="icon-button" type="button" aria-label="${title}" title="${title}" ${attributes}>${icon(name)}</button>`;
}

function renderFeature() {
  const region = $('brief-feature');
  region.hidden = state.view !== 'brief';
  if (region.hidden) return;
  if ($('weekly-feature') && !$('weekly-feature').hidden && featureDay === shanghaiDay()) {
    for (const link of region.querySelectorAll('[data-overlay]')) {
      const params = new URLSearchParams(link.hash.split('?')[1]);
      const item = eventMap.get(params.get('event') || params.get('figure'));
      if (item) link.href = params.has('figure') ? figureRoute(item) : eventRoute(item);
    }
    return;
  }
  region.innerHTML = `<div id="weekly-feature"></div>
    <section class="today-section" aria-labelledby="brief-title">
      <div class="feature-heading">
        <h2 id="brief-title">今日重点</h2>
        <div class="daily-tools">

          ${highlights.length ? iconControl('Copy', '复制今日重点', 'data-copy-edition') : ''}<span id="copy-status" role="status"></span>
        </div>
      </div>
      ${highlights.length ? `<ol class="today-highlights">${highlights.map((item, index) =>
        `<li><a href="${esc(eventRoute(item))}" data-overlay title="${esc(item.title)}">
          <span class="highlight-number" aria-hidden="true">${String(index + 1).padStart(2,'0')}</span>
          <span class="highlight-copy">
            <span class="highlight-meta">${brandGlyph(eventBrand(item))}${esc(item.vendor)}
              <span>${esc(item.category)}</span></span>
            <strong>${esc(item.title)}</strong>
          </span>${icon('ChevronRight')}
        </a></li>`).join('')}</ol>` : '<p class="brief-empty">暂无今日重点。</p>'}
    </section>`;
  renderWeekly();
}

function shanghaiDay() {
  const parts = Object.fromEntries(shanghaiCalendar.formatToParts(new Date()).map(({type, value}) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

function weeklyItems(day = shanghaiDay()) {
  return weekly.items.filter(pick => pick.status === 'active' && pick.featuredOn <= day
    && day < pick.expiresOn && eventMap.get(pick.eventId)?.image)
    .sort((a, b) => a.rank - b.rank);
}

function renderWeekly(day = shanghaiDay()) {
  const region = $('weekly-feature');
  if (!region) return;
  const picks = weeklyItems(day);
  if (featureDay !== day || featureIndex >= picks.length) featureIndex = 0;
  featureDay = day;
  const pick = picks[featureIndex];
  const item = pick && eventMap.get(pick.eventId);
  const detail = item && esc(eventRoute(item));
  $('brief-feature').classList.toggle('no-weekly', !item);
  region.hidden = !item;
  if (!item) { region.replaceChildren(); return; }
  region.innerHTML = `<section aria-labelledby="weekly-title">
    <div class="feature-heading">
      <h2 id="weekly-title">本周重点推荐</h2>
    </div>
    <div class="feature-panel" role="region" aria-roledescription="轮播" aria-label="本周重点推荐">
      <article class="feature-story" data-feature-event="${item.id}" aria-live="${featurePaused ? 'polite' : 'off'}">
        <a class="feature-media" href="${esc(figureRoute(item))}" data-overlay aria-label="${esc(item.product)}，查看大图">
          <img src="${asset(item.image.src)}" alt="${esc(item.image.alt)}" decoding="async" fetchpriority="high">
        </a>
        <div class="feature-copy">
          <h3><a href="${detail}" data-overlay title="${esc(item.title)}">${esc(pick.headline || item.title)}</a></h3>
          <p>${esc(pick.summary)}</p>
          <div class="story-links"><a class="feature-primary" href="${detail}" data-overlay>查看详情${icon('ChevronRight')}</a>
            ${externalLink(item.source, '查看原文')}</div>
        </div>
      </article>
      ${picks.length > 1 ? `<div class="feature-nav" role="group" aria-label="切换本周推荐">
        <ol class="feature-tabs">${picks.map(({eventId}, index) => {
          const option = eventMap.get(eventId);
          return `<li><button type="button" data-feature-index="${index}" aria-label="${esc(option.title)}"
            title="${esc(option.title)}" aria-pressed="${index === featureIndex}"></button></li>`;
        }).join('')}</ol>
        <span class="feature-position">${featureIndex + 1} / ${picks.length}</span>
        ${iconControl('ChevronLeft', '上一条重点', 'data-feature-step="-1"')}
        ${iconControl(featurePaused ? 'Play' : 'Pause', featurePaused ? '播放轮播' : '暂停轮播', 'data-feature-play')}
        ${iconControl('ChevronRight', '下一条重点', 'data-feature-step="1"')}
      </div>` : ''}
    </div>
  </section>`;
}

function facetButtons(key, options, counts, total, label) {
  const current = state[key];
  const selected = id => id ? current.includes(id) : !current.length;
  const chip = (id, name, tone, n) => `<button type="button" class="category-button tone-${tone}"
    data-facet="${key}" data-value="${esc(id)}" data-count="${n}" aria-pressed="${selected(id)}" ${id && !n && !selected(id) ? 'disabled' : ''}>
    <span class="category-name"><span class="category-dot" aria-hidden="true"></span>${esc(name)}</span>
    <span class="category-count">${n}</span></button>`;
  return chip('', label, 'green', total) + options.filter(o => counts.has(o.id) || selected(o.id))
    .map(o => chip(o.id, o.label || o.id, o.tone, counts.get(o.id) || 0)).join('');
}

function renderCategories() {
  const counts = new Map();
  let total = 0;
  for (const item of data.news) {
    if ((!collections[state.view] || collections[state.view](item)) && matches(item, {category:[]})) {
      counts.set(item.category, (counts.get(item.category) || 0) + 1);
      total++;
    }
  }
  $('category-chips').innerHTML = facetButtons('category', data.categories.map(({id,tone}) => ({id,tone})), counts, total, '全部分类');
}

function selectSegment(group, selected) {
  const buttons = [...group.querySelectorAll('button')];
  const index = buttons.findIndex(selected);
  group.style.setProperty('--slots', buttons.length);
  group.style.setProperty('--position', Math.max(0,index));
  group.classList.toggle('no-choice', index === -1);
  buttons.forEach((button,i) => button.setAttribute('aria-pressed', String(i === index)));
}

const narrowFilters = matchMedia('(max-width: 46rem)');
const usesScope = view => onFeed(view) || view === 'games';
function expandFilters(open) {
  const mobile = narrowFilters.matches && usesScope(state.view);
  const sheet = $('filter-sheet');
  const host = mobile ? $('sheet-fields') : $('advanced');
  if ($('filter-fields').parentElement !== host) host.append($('filter-fields'));
  $('more-filters-label').setAttribute('aria-expanded', String(open));
  $('more-filters-label').setAttribute('aria-controls', mobile ? 'filter-sheet' : 'filter-fields');
  $('advanced').hidden = mobile || !open;
  if (mobile && open) {
    if (!sheet.open) sheet.showModal();
  } else if (sheet.open) sheet.close();
}

const facetPanels = [...document.querySelectorAll('#filters .category-panel')];

function fitFacetRows() {
  const folded = [];
  for (const panel of facetPanels) {
    if (panel.hidden) continue;
    const toggle = panel.querySelector('.facet-toggle');
    const chips = [...panel.querySelectorAll('[data-facet]')];
    if (!chips.length) continue;
    // First allow the full row. Only reserve the disclosure's width if the tags wrap.
    panel.classList.add('measuring');
    for (const chip of chips) chip.hidden = false;
    toggle.hidden = chips.at(-1).offsetTop === chips[0].offsetTop;
    panel.classList.remove('measuring');
    const expanded = !toggle.hidden && toggle.getAttribute('aria-expanded') === 'true';
    toggle.setAttribute('aria-expanded', String(expanded));
    toggle.firstElementChild.textContent = (expanded ? '收起' : '更多') + panel.querySelector('.facet-label').textContent;
    if (toggle.hidden || expanded) continue;
    const top = chips[0].offsetTop;
    const extra = chips.filter(chip => chip.offsetTop !== top);
    for (const chip of extra) {
      chip.hidden = true;
      if (chip.dataset.value && chip.getAttribute('aria-pressed') === 'true') {
        folded.push([chip.dataset.facet, chip.querySelector('.category-name').textContent, chip.dataset.value]);
      }
    }
  }
  appliedFilters(folded);
}

function appliedFilters(folded) {
  const values = {
    q: state.q, vendor: (state.view === 'games' ? gameVendors : vendorNames).get(state.vendor), product: state.product,
    issue: state.issue && fullDate(state.issue),
  };
  const chips = Object.entries(usesScope(state.view) ? values : {}).filter(([,v]) => v);
  $('more-filters-label').classList.toggle('has-values', !!chips.length);
  chips.push(...folded);
  $('applied').hidden = !chips.length;
  $('applied').innerHTML = chips.map(([key,value,id]) =>
    `<button type="button" data-remove="${key}" data-value="${esc(id)}" title="移除：${esc(value)}"><span>${esc(value)}</span>${icon('X')}</button>`).join('');
}

function resetScope() {
  change(state.view, {catalog:state.catalog, gameTab:state.gameTab, mode:state.mode,
    span:state.view === 'games' ? '7' : state.view === 'brief' ? 'latest' : onFeed(state.view) ? 'all' : ''});
}

function categoryAlternative() {
  if (!onFeed(state.view) || !state.category.length) return '';
  const sameWindow = state.mode === 'recommended' && data.news.some(item => matches(item, {mode:'all'}));
  const scope = sameWindow ? {mode:'all'} : {mode:'all', span:'all', issue:''};
  if (!data.news.some(item => matches(item, scope))) return '';
  const url = route(state.view, {...state, ...scope, page:1, event:'', poster:'', figure:''});
  return `<a class="plain-link" href="${esc(url)}">${sameWindow ? '查看该分类全部动态' : '查看该分类全部历史'}</a>`;
}

function posterCover(issue) {
  const kind = Object.keys(issue.posters)[0];
  if (!kind) return '';
  return `<a class="daily-cover" href="${esc(posterRoute(issue, kind))}" data-overlay aria-label="预览${dateLabel(issue.date)}${posterNames[kind]}海报">
    <img src="${asset(issue.posters[kind])}" alt="${dateLabel(issue.date)}日报海报局部" loading="lazy" decoding="async">
  </a>`;
}

function posterActions(issue, compact = false, active = '') {
  return Object.keys(issue.posters).map(kind => {
    const label = compact && !kind.startsWith('page-') ? (kind === 'illustrated' ? '插画版' : '专业版') : posterNames[kind];
    return `<a class="outline-link" href="${esc(posterRoute(issue, kind))}" data-overlay${kind === active ? ' aria-current="page"' : ''}>
      ${icon('Image')}${label}</a>`;
  }).join('');
}

function catalogMatch(entry) {
  const company = entry.kind === 'company' ? entry : entry.owner;
  return (!state.vendor || state.vendor === normalize(company?.name || ''))
    && queried([entry.name, company?.name, entry.focus, ...(entry.aliases || []), ...(company?.aliases || []),
      ...(entry.kind === 'product' ? entry.rows.map(item => item.product) : [])].join(' '));
}

function catalogName(entry) {
  return `<a class="entity-link entity-name" href="${esc(profileRoute(entry))}">${brandGlyph(profileBrand(entry))}<span>${esc(entry.name)}</span></a>`;
}

function catalogRow(entry) {
  const latest = entry.rows[0];
  return `<li class="catalog-row" data-profile-key="${esc(entry.key)}">
    <div class="catalog-copy">
      <h3>${catalogName(entry)}</h3>
      ${entry.kind === 'product' ? `<div class="catalog-owner">${esc([entry.owner?.name, entry.type].filter(Boolean).join(' · '))}</div>` : ''}
      ${entry.focus ? `<p>${esc(entry.focus)}</p>` : ''}
    </div>
    <div class="catalog-meta"><span>${entry.rows.length} 条动态</span>
      ${latest ? time(latest.collectedOn || latest.issue, true) : '<small>暂无收录</small>'}
    </div>
  </li>`;
}

function catalogSection(id, title, rows) {
  if (!rows.length) return '';
  const columns = ['关注对象', '公司', '方向', '公开入口', '关注点', '最近收录'];
  return `<section class="catalog-section" id="${id}" tabindex="-1">
    <div class="section-heading"><h2>${title}</h2><span>${rows.length}</span></div>
    <div class="table-frame"><table class="registry-table focus-table">
      <thead><tr>${columns.map(label => `<th scope="col">${label}</th>`).join('')}</tr></thead>
      <tbody>${rows.map(entry => {
        const link = data.sourceCatalog.find(source => source.target === entry.key);
        const day = entry.rows[0]?.collectedOn || entry.rows[0]?.issue;
        const fields = [
          catalogName(entry) + `<small>${entry.rows.length} 条动态</small>`,
          entry.owner ? `<a class="plain-link" href="${esc(profileRoute(entry.owner))}">${esc(entry.owner.name)}</a>` : '—',
          esc(entry.type || '公司'),
          link ? externalLink(link.url, link.kind === '代码仓库' ? 'GitHub' : '原站') : '—',
          esc(entry.focus || '—'), day ? time(day, true) : '暂无收录',
        ];
        return `<tr data-profile-key="${esc(entry.key)}">${fields.map((field, i) => `<td data-label="${columns[i]}">${field}</td>`).join('')}</tr>`;
      }).join('')}</tbody>
    </table></div>
  </section>`;
}

function renderProducts() {
  if (state.catalog === 'all') {
    const rows = allProducts.filter(catalogMatch);
    return {html:rows.length
      ? `<ul class="catalog-list">${rows.slice(0, state.page * PAGE_SIZE).map(catalogRow).join('')}</ul>${moreButton(rows.length)}`
      : emptyState('产品'), count:rows.length, label:'项产品'};
  }
  const companies = focusCompanies.filter(catalogMatch);
  const models = focusProducts.filter(catalogMatch);
  const count = companies.length + models.length;
  const jumps = companies.length && models.length ? `<div class="catalog-index" aria-label="关注清单分组">
    <button class="text-button" type="button" data-jump="focus-companies">关注公司</button>
    <button class="text-button" type="button" data-jump="focus-products">重点模型与产品</button></div>` : '';
  return {html:count
    ? `${jumps}${catalogSection('focus-products', '重点模型与产品', models)}${catalogSection('focus-companies', '关注公司', companies)}`
    : emptyState('关注对象'), count, label:'个关注对象'};
}

function reviewRow(review, showProduct = true) {
  const profile = profiles.get('product:' + review.product);
  return `<article class="review-row" data-review-id="${esc(review.id)}">
    <div class="story-meta">
      <span class="category-label tone-${review.kind === 'hands-on' ? 'green' : 'blue'}">${esc(reviewKinds[review.kind])}</span>
      ${time(review.date, true)}${review.version ? `<span>${esc(review.version)}</span>` : ''}
    </div>
    <h3>${esc(review.title)}</h3>
    <p>${esc(review.summary)}</p>
    <div class="story-links">
      ${review.url ? `<a class="plain-link" href="${esc(review.url)}" target="_blank" rel="noopener noreferrer">${icon('Link2')}查看原文</a>` : ''}
      <span class="review-source">${esc(review.source)}</span>
      ${showProduct && profile ? `<a class="plain-link" href="${esc(profileRoute(profile))}">${esc(profile.name)}档案</a>` : ''}
    </div>
  </article>`;
}

function renderReviews() {
  const rows = reviews.filter(review => (!state.kind || state.kind === review.kind)
    && (!state.profile || state.profile === 'product:' + review.product)
    && queried([review.title, review.version, review.source, review.summary,
      profiles.get('product:' + review.product)?.name].join(' ')));
  const product = profiles.get(state.profile);
  const scope = product ? `<div class="active-product"><span>产品：${esc(product.name)}</span>
    <button class="icon-button" type="button" data-clear-review-product aria-label="取消产品筛选" title="取消产品筛选">${icon('X')}</button></div>` : '';
  $('result-count').textContent = rows.length + ' 条资料';
  return scope + (rows.length ? `<div class="review-list">${rows.slice(0, state.page * PAGE_SIZE).map(review => reviewRow(review)).join('')}</div>${moreButton(rows.length)}`
    : emptyState('资料'));
}

function renderSources() {
  if (monitorCatalog) return renderMonitorCatalog();
  const rows = data.sourceCatalog.filter(item => queried([item.name, item.kind, item.focus].join(' ')));
  $('result-count').textContent = rows.length + ' 个信源';
  const columns = ['来源', '类型', '跟进范围', '公开入口'];
  return rows.length ? `<div class="table-frame source-table"><table class="registry-table">
    <thead><tr>${columns.map(label => `<th scope="col">${label}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(item => {
      const profile = profiles.get(item.target);
      const cells = [profile ? `<a class="entity-link" href="${esc(profileRoute(profile))}">${esc(item.name)}</a>` : esc(item.name),
        esc(item.kind), esc(item.focus), externalLink(item.url, '打开公开来源')];
      return `<tr>${cells.map((cell, i) => `<td data-label="${columns[i]}">${cell}</td>`).join('')}</tr>`;
    }).join('')}</tbody></table></div>` : emptyState('信源');
}

function labeledSelect(id, label, value, choices) {
  return `<label class="topic-select" for="${id}"><span>${esc(label)}</span>
    <select id="${id}">${choices.map(([key, name]) =>
      `<option value="${esc(key)}"${key === value ? ' selected' : ''}>${esc(name)}</option>`).join('')}</select></label>`;
}

function renderMonitorCatalog() {
  const {groups, rows, wechatVersion} = monitorCatalog;
  const chosen = rows.filter(item => (!state.sourceGroup || item.group === state.sourceGroup)
    && queried([item.name, groups[item.group], item.focus, item.status, item.priority].join(' ')));
  $('result-count').textContent = `${chosen.length}／${rows.length} 个信源`;
  const picks = labeledSelect('source-group', '信源类型', state.sourceGroup, [['', '全部类型'], ...Object.entries(groups)]);
  const labels = ['信源', '类型', '跟进范围', '安排与状态', '入口'];
  return `<div class="topic-toolbar">${picks}
    <span class="topic-context">${rows.filter(row => row.group === 'wechat').length} 个旧公众号 · ${esc(wechatVersion)} · 未接通自动采集</span>
    <a class="plain-link topic-source-entry" href="monitor-sources.json" download>${icon('Download')}导出信源</a></div>${
    chosen.length ? `<div class="table-frame source-table"><table class="registry-table">
      <thead><tr>${labels.map(label => `<th scope="col">${label}</th>`).join('')}</tr></thead>
      <tbody>${chosen.slice(0, state.page * PAGE_SIZE).map(item => {
        const cells = [esc(item.name), esc(groups[item.group]), esc(item.focus),
          `${esc(item.priority)}<small>${esc(item.status)}</small>`, item.url ? externalLink(item.url, '公开入口') : '仅登记'];
        return `<tr>${cells.map((cell, i) => `<td data-label="${labels[i]}">${cell}</td>`).join('')}</tr>`;
      }).join('')}</tbody></table></div>${moreButton(chosen.length)}` : emptyState('信源')}`;
}

// Facets are for discovery only. Keep the edition category and curated game entry intact.
const gameAreas = {
  design: '策划与玩法', art: '美术资产', ui: 'UI 设计', engine: '程序与引擎',
  motion: '动画与特效', audio: '音频与本地化', qa: 'AI 测试', marketing: '营销与发行',
  play: '玩家体验', world: '可玩世界', industry: '产业动态',
};
const gameRoles = [...new Set([...(gameTopic?.roles || []), '测试', '运营发行', 'AI产品'])];
const gameAreaOptions = Object.entries(gameAreas).map(([id,label]) =>
  ({id,label,tone:['art','motion','ui','audio'].includes(id)?'orange':['qa','engine','world'].includes(id)?'blue':'green'}));
const gameRoleOptions = gameRoles.map(id => ({id,tone:'slate'}));
function gameFacets(entry) {
  const item = eventMap.get(entry.id);
  const areas = new Set([entry.track]);
  const roles = new Set(entry.roles);
  const title = item.title;
  if (['AI玩法-案例库','AI玩法-趋势分析','AI策划/AI玩法'].includes(item.category) || /玩法|桌游|卡牌|对局|剧情|策略游戏|关卡设计|竞品观察|科技树|可玩样例|游戏原型|可试玩的/.test(title)) areas.add('design');
  if (entry.dossier === 'devtools' || /Unity|Godot|引擎|虚幻|Luau|MCP/.test(title)) areas.add('engine');
  if (entry.dossier === 'mesh' && !/语音|音效/.test(title) || /美术|纹理|素材生成/.test(title)) areas.add('art');
  if (item.category === 'AI UI 工具' || /界面布局|界面设计|UI 设计|HUD|Figma/.test(title)) areas.add('ui');
  if (/3D动画生成|AI视频生成/.test(item.category) || /动作|骨骼|Animation|Motion|动画|特效|VFX/i.test(title)) areas.add('motion');
  if (/音乐|语音|音频|音效|翻译|本地化|Voice/i.test(title)) areas.add('audio');
  if (entry.dossier === 'checks' && entry.track === 'pipeline' || /测试工具|自动化测试|质检|缺陷复现|游戏测试|输入回放/.test(title)) areas.add('qa');
  if (/发行|投放|买量|提审|运营|客服|留存|归因|月活/.test(title)) areas.add('marketing');
  if (entry.track === 'pipeline' && areas.size === 1) areas.add('engine');
  if (areas.has('qa')) roles.add('测试');
  if (areas.has('marketing')) roles.add('运营发行');
  if (areas.has('design')) roles.add('策划');
  if (areas.has('ui')) roles.add('美术');
  if (entry.track === 'play' || areas.has('design') || /工作台|协作|开放试玩|创作平台|开发套件/.test(title)) roles.add('AI产品');
  return {entry, item, areas, roles};
}
const games = (gameTopic?.entries || []).map(gameFacets);
function gameRows(span, issue) {
  return games.filter(({entry:e,item}) =>
    (state.gameTab === 'dossiers' || !e.caseStudy)
    && (state.gameTab !== 'featured' || e.featured)
    && inTimeRange(item,span,issue)
    && (!state.vendor || item.vendors.includes(state.vendor))
    && queried([item.searchText,e.angle,gameTopic.tracks[e.track],...e.roles].join(' ')));
}
function gameFacetRow(id, key, field, options, rows, matchesOtherFacet, label) {
  const counts = new Map();
  let total = 0;
  // Keep tag positions stable; the opposite facet changes counts, not membership.
  for (const row of rows) {
    const increment = Number(matchesOtherFacet(row));
    total += increment;
    for (const k of row[field]) counts.set(k,(counts.get(k)||0) + increment);
  }
  $(id).innerHTML = facetButtons(key,options,counts,total,label);
}
function renderGameTopic() {
  const dossiers = state.gameTab === 'dossiers';
  const areaOptions = state.gameTrack.includes('pipeline') ? [{id:'pipeline',label:'制作与测试',tone:'green'},...gameAreaOptions] : gameAreaOptions;
  const pool = gameRows(state.span,state.issue);
  const byRole = row => !state.gameRole.length || state.gameRole.some(role => row.roles.has(role));
  const byArea = row => !state.gameTrack.length || state.gameTrack.some(area => row.areas.has(area));
  gameFacetRow('game-areas','gameTrack','areas',areaOptions,pool,byRole,'全部方向');
  gameFacetRow('game-roles','gameRole','roles',gameRoleOptions,pool,byArea,'全部岗位');
  const filtered = pool.filter(byArea).filter(byRole).sort((a,b) => collected(b.item).localeCompare(collected(a.item)));
  $('edition-count').textContent = filtered.length + ' 条';
  $('result-count').textContent = filtered.length + (dossiers ? ' 条竞品资料' : ' 条专题动态');
  const list = rows => `<div class="story-list">${rows.map(({item,entry}) => newsRow(item,entry)).join('')}</div>`;
  if (!filtered.length) {
    const more = (state.span !== 'all' || state.issue) && gameRows('all','').some(row => byArea(row) && byRole(row));
    return emptyState(dossiers ? '竞品案例' : '专题动态', more ? '<button type="button" class="plain-link" data-span="all">查看全部历史</button>' : '');
  }
  if (!dossiers) return list(filtered.slice(0,state.page * PAGE_SIZE)) + moreButton(filtered.length);
  return gameTopic.dossiers.map(record => {
    const items = filtered.filter(row => row.entry.dossier === record.id);
    return items.length ? `<section class="profile-section topic-dossier">
      <div class="section-heading"><h3>${esc(record.name)}</h3><span>${items.length} 条</span></div>
      <p class="topic-context">${esc(record.note)}</p>${list(items)}</section>` : '';
  }).join('');
}

function renderEvaluation() {
  const benchmark = eventMap.get(data.evaluationEvent);
  return `<div class="reference-layout">
    <section class="profile-section" aria-labelledby="evaluation-label">
      <div class="section-heading"><h3 id="evaluation-label">评估记录口径</h3></div>
      <dl class="evaluation-grid">
        <div><dt>版本与环境</dt><dd>模型版本、体验入口、地区限制、测试日期</dd></div>
        <div><dt>任务与对照</dt><dd>输入素材、操作步骤、基线或预期结果</dd></div>
        <div><dt>结果与限制</dt><dd>可复现结果、失败样例、未测试的能力</dd></div>
        <div><dt>证据</dt><dd>官方文档、第三方原文、实测截图或录屏</dd></div>
      </dl>
    </section>
    ${benchmark ? `<section class="profile-section"><div class="section-heading"><h3>评测动态</h3></div>${renderNews([benchmark])}</section>` : ''}
    <section class="profile-section"><div class="section-heading"><h3>已收录参考</h3><a class="plain-link" href="#reviews">全部测评与调研</a></div>
      <div class="review-list">${reviews.slice(0, 3).map(review => reviewRow(review)).join('')}</div></section>
  </div>`;
}

const knowledgeRows = [
  ...data.news.map(item => ({kind:'event', item, title:normalize(item.title + ' ' + item.product), text:item.searchText})),
  ...reviews.map(item => ({kind:'review', item, title:normalize(item.title + ' ' + item.version),
    text:normalize([item.title, item.version, item.summary, item.source, profiles.get('product:' + item.product)?.name].join(' '))})),
  ...[...profiles.values()].map(item => ({kind:'profile', item, title:normalize(item.name),
    text:normalize([item.name, item.owner?.name, item.focus, ...(item.aliases || []), ...(item.prefixes || [])].join(' '))})),
];

function searchScore(row, query, question) {
  if (row.title.includes(query)) return 12;
  if (row.text.includes(query)) return 8;
  const terms = query.split(/[^\p{L}\p{N}.-]+/u).filter(Boolean);
  if (terms.length && terms.every(term => row.text.includes(term))) return 4 + terms.filter(term => row.title.includes(term)).length;
  if (!question) return 0;
  const keywords = query.match(/[a-z][\da-z.-]{2,}|[\p{Script=Han}]+/gu) || [];
  const pieces = keywords.flatMap(term => {
    const part = term.replace(/^(请问|请解释|请介绍|想了解|我想知道|能否|可以|一下)+|(?:是什么|如何使用|怎么用|怎么样|有哪些|什么时候|发布了吗|有官网吗|能做什么|最新消息|的历史|吗|呢)+$/gu, '').trim();
    return part.length >= 2 ? [part] : [];
  });
  const matches = pieces.filter(term => row.text.includes(term));
  return matches.length ? 1 + matches.filter(term => row.title.includes(term)).length : 0;
}

function renderKnowledge(question) {
  const query = normalize(state.q);
  const rows = query ? knowledgeRows.map(row => ({...row, score:searchScore(row, query, question)}))
    .filter(row => row.score).sort((a, b) => b.score - a.score) : [];
  const intro = question ? `<form id="ask-form" class="ask-form" role="search">
    <input type="search" name="q" value="${esc(state.q)}" placeholder="例如：Genie 4 如何使用？" aria-label="检索问题" maxlength="160" required>
    <button class="outline-link" type="submit">${icon('Search')}查找资料</button>
  </form>` : '';
  $('result-count').textContent = query ? rows.length + ' 条匹配' : '';
  if (!query) return intro + (question ? '' : `<div class="knowledge-index">
    <a href="#news?mode=all&span=all"><strong>公开动态</strong><span>${data.news.length} 条</span></a>
    <a href="#products"><strong>重点关注</strong><span>${focusProducts.length + focusCompanies.length} 个</span></a>
    <a href="#reviews"><strong>测评与调研</strong><span>${reviews.length} 条</span></a>
    <a href="#watch"><strong>来源与账号</strong><span>${data.sourceCatalog.length} 个</span></a>
  </div>`);
  return intro + (rows.length ? `<div class="knowledge-results">${rows.slice(0, state.page * PAGE_SIZE).map(({kind, item}) => {
    if (kind === 'event') return newsRow(item);
    if (kind === 'review') return `<div class="review-list">${reviewRow(item)}</div>`;
    return `<ul class="catalog-list">${catalogRow(item)}</ul>`;
  }).join('')}</div>${moreButton(rows.length)}` : emptyState('已收录资料'));
}

function renderProfile(entry) {
  const isCompany = entry.kind === 'company';
  const latest = entry.rows[0];
  const versions = isCompany ? [] : Array.from(new Set(entry.rows.map(item => item.product).filter(Boolean)));
  const events = state.version ? entry.rows.filter(item => item.product === state.version) : entry.rows;
  const profileReviews = reviews.filter(review => entry.key === 'product:' + review.product);
  const productLinks = isCompany ? Array.from(entry.products).sort((a, b) =>
    (b.rows[0]?.issue || '').localeCompare(a.rows[0]?.issue || '') || collator.compare(a.name, b.name)) : [];
  const back = route('products', {catalog:state.catalog || (!entry.watched ? 'all' : ''), vendor:state.vendor, q:state.q});
  return `<a class="plain-link profile-back" href="${esc(back)}">${icon('ArrowLeft')}返回产品与项目</a>
    <section class="profile-summary" aria-label="${esc(entry.name)}档案">
      <div class="profile-info">
        ${!isCompany && entry.owner ? `<a class="plain-link" href="${esc(profileRoute(entry.owner))}">${esc(entry.owner.name)}</a>` : ''}
        ${entry.focus ? `<p>${esc(entry.focus)}</p>` : ''}
        ${latest ? `<a class="profile-latest" data-overlay href="${esc(eventRoute(latest))}">最近收录：${esc(latest.title)}</a>` : ''}
      </div>
      <dl class="profile-stats"><div><dt>历史动态</dt><dd>${entry.rows.length} 条</dd></div>
        <div><dt>最近收录</dt><dd>${latest ? time(latest.collectedOn || latest.issue, true) : '暂无'}</dd></div>
        ${profileReviews.length ? `<div><dt>测评与资料</dt><dd><button class="text-button profile-jump" type="button" data-jump="profile-reviews">${profileReviews.length} 条资料</button></dd></div>` : ''}
      </dl>
    </section>
    ${productLinks.length ? `<section class="profile-section"><div class="section-heading"><h2>相关产品</h2><a class="plain-link" href="${esc(route('products', {catalog:'all', vendor:normalize(entry.name)}))}">全部产品</a></div>
      <div class="profile-product-links">${productLinks.slice(0, 12).map(product =>
        `<a class="plain-link" href="${esc(profileRoute(product))}">${esc(product.name)}</a>`).join('')}</div></section>` : ''}
    <section class="profile-section">
      <div class="section-heading profile-history"><h2>历史动态</h2>
        ${versions.length > 1 ? `<select id="profile-version" aria-label="按型号或产品名筛选">
          ${option('', '所有型号')}${versions.map(version => option(version, version)).join('')}</select>` : ''}
      </div>
      ${events.length ? renderNews(events) : '<div class="no-results"><h3>暂无收录动态</h3></div>'}
    </section>
    ${profileReviews.length ? `<section class="profile-section" id="profile-reviews" tabindex="-1">
      <div class="section-heading"><h2>相关测评与资料</h2><a class="plain-link" href="${esc(route('reviews', {profile:entry.key}))}">全部资料</a></div>
      <div class="review-list">${profileReviews.slice(0, 3).map(review => reviewRow(review, false)).join('')}</div>
    </section>` : ''}`;
}

function renderArchive() {
  const month = state.month || latestIssue.date.slice(0, 7);
  const issues = data.issues.filter(issue => issue.date.startsWith(month + '-'));
  const monthPicker = archiveMonths.size > 1 ? `<div class="archive-toolbar"><label for="archive-month">归档月份</label>
    <select id="archive-month">${Array.from(archiveMonths, key => `<option value="${key}"${month === key ? ' selected' : ''}>
      ${key.slice(0, 4)} 年 ${Number(key.slice(5, 7))} 月</option>`).join('')}</select></div>` : '';
  return `${monthPicker}<div class="archives">${issues.map(issue => {
    const headlines = data.news.filter(item => item.issue === issue.date && item.highlight);
    const cover = posterCover(issue);
    return `<article class="archive-row${cover ? '' : ' archive-text-only'}" data-issue-date="${issue.date}">
      ${cover}
      <div>
        <div class="archive-meta">${icon('CalendarDays')}${time(issue.date, true)} <span>${issue.count} 条资讯</span></div>
        <h2><a href="${esc(issueRoute(issue.date))}">${dateLabel(issue.date)}日报</a></h2>
        <ul class="archive-headlines">${headlines.map(item => `<li><a href="${esc(eventRoute(item))}" data-overlay>${esc(item.title)}</a></li>`).join('')}</ul>
        <div class="poster-actions"><a class="outline-link" href="${esc(issueRoute(issue.date))}">查看整期</a>${posterActions(issue)}</div>
      </div>
    </article>`;
  }).join('')}</div>`;
}

function clearButtonVisible() {
  return !!(state.q || state.issue || state.category.length || state.vendor || state.product || state.kind
    || state.gameTrack.length || state.gameRole.length || state.sourceGroup);
}

function render() {
  const [title, kicker] = views[state.view];
  const isFeed = onFeed(state.view), isArchive = state.view === 'archive';
  const isCollection = Object.hasOwn(collections, state.view);
  const isSources = state.view === 'watch', isPlan = state.view === 'plan';
  const isGames = state.view === 'games';
  const isKnowledge = state.view === 'knowledge', isAsk = state.view === 'ask';
  const isCatalog = state.view === 'products', isReviews = state.view === 'reviews';
  const canFilterNews = isFeed || isCollection;
  const entry = isCatalog ? profiles.get(state.profile) : null;
  $('page-title').innerHTML = entry ? brandGlyph(profileBrand(entry)) + `<span>${esc(entry.name)}</span>` : esc(title);
  $('page-kicker').textContent = entry ? (entry.kind === 'company' ? '公司档案' : '产品档案') : kicker;
  $('section-title').textContent = state.view === 'brief' ? '今日速览' : '每日 AI 资讯';
  $('edition-range').textContent = isFeed && state.issue ? fullDate(state.issue) + ' 收录' : '';
  $('edition-count').textContent = isArchive ? data.issues.length + ' 期' : '';
  $('workspace').dataset.view = state.view;
  const activeView = state.view === 'news' ? 'brief' : state.view;
  for (const link of document.querySelectorAll('[data-view-link]')) {
    const selected = link.dataset.viewLink === activeView && (!isCatalog || (link.dataset.catalogView || '') === state.catalog);
    if (selected) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  if (['concepts', 'plan'].includes(state.view)) $('nav-reference').open = true;
  $('filters').hidden = isArchive || isPlan || isAsk || isKnowledge || !!entry;
  $('list-toolbar').hidden = isArchive || isPlan || !!entry || (isAsk && !state.q);
  $('scope-strip').hidden = !usesScope(state.view);
  $('mode-picker').hidden = !isFeed;
  $('game-picker').hidden = !isGames;
  $('game-forecast').hidden = !isGames;
  $('game-directions').hidden = !isGames;
  $('game-positions').hidden = !isGames;
  $('more-filters-label').hidden = !usesScope(state.view);
  $('catalog-picker').hidden = !isCatalog || !!entry;
  $('categories').hidden = !canFilterNews;
  $('date-wrap').hidden = !canFilterNews && !isGames;
  $('vendor-wrap').hidden = !(canFilterNews || isCatalog || isGames);
  $('review-wrap').hidden = !isReviews;
  const defaultSpan = isGames ? '7' : state.view === 'brief' ? 'latest' : 'all';
  $('clear-filters').hidden = !clearButtonVisible() && !(usesScope(state.view) && state.span !== defaultSpan);
  $('clear-filters').textContent = usesScope(state.view) ? '重置筛选' : '清除筛选';
  $('clear-search').hidden = !state.q;
  const searchLabel = isReviews ? '搜索测评、作者或版本' : isSources ? '搜索信源或关注范围'
    : isGames ? '搜索游戏、工具或厂商' : isCatalog ? '搜索公司、模型或产品' : '搜索资讯、厂商或产品';
  $('search').placeholder = searchLabel;
  $('search').setAttribute('aria-label', searchLabel);
  if ($('search').value !== state.q) $('search').value = state.q;
  if (isKnowledge && $('global-query').value !== state.q) $('global-query').value = state.q;
  $('issue-filter').value = state.issue;
  $('vendor-filter').value = state.vendor;
  $('review-kind').value = state.kind;
  const activeFilter = state.product && !usesScope(state.view) ? `产品：${state.product}` : '';
  $('active-product').innerHTML = canFilterNews && activeFilter ? `<span>${esc(activeFilter)}</span>
    <button class="icon-button" type="button" data-remove-focus aria-label="取消当前筛选" title="取消当前筛选">${icon('X')}</button>` : '';
  $('active-product').hidden = !canFilterNews || !activeFilter;
  selectSegment($('mode-picker'), b => b.dataset.mode === state.mode);
  selectSegment($('game-picker'), b => b.dataset.gameTab === state.gameTab);
  selectSegment($('time-picker'), b => b.dataset.span === state.span && !state.issue);
  selectSegment($('catalog-picker'), b => b.dataset.catalog === (state.catalog || 'focus'));

  renderFeature();
  $('result-count').textContent = '';
  if (isArchive) {
    $('results').innerHTML = renderArchive();
  } else if (canFilterNews) {
    const rows = data.news.filter(item => (!isCollection || collections[state.view](item)) && matches(item));
    const selectedIssue = issueMap.get(state.issue);
    const posters = selectedIssue ? posterActions(selectedIssue, true) : '';
    renderCategories();
    if (isFeed) {
      $('edition-count').textContent = rows.length + ' 条';
      $('result-count').textContent = rows.length + ' 条资讯';
    } else {
      $('result-count').textContent = rows.length + ' 条资讯';
    }
    $('results').innerHTML = (posters ? `<div class="poster-actions">${posters}</div>` : '')
      + (rows.length ? renderNews(rows) : emptyState('资讯', categoryAlternative()));
  } else if (isReviews) {
    $('results').innerHTML = renderReviews();
  } else if (isSources) {
    $('results').innerHTML = renderSources();
  } else if (isGames) {
    $('results').innerHTML = renderGameTopic();
  } else if (isPlan) {
    $('results').innerHTML = renderEvaluation();
  } else if (isKnowledge || isAsk) {
    $('results').innerHTML = renderKnowledge(isAsk);
  } else if (entry) {
    $('results').innerHTML = renderProfile(entry);
    if ($('profile-version')) $('profile-version').value = state.version;
  } else if (isCatalog) {
    const listing = renderProducts();
    $('result-count').textContent = listing.count + ' ' + listing.label;
    $('results').innerHTML = listing.html;
  }
  fitFacetRows();
  if (usesScope(state.view)) {
    $('sheet-apply').textContent = '查看结果 · ' + $('edition-count').textContent;
    $('list-toolbar').hidden = $('clear-filters').hidden && $('applied').hidden;
    $('result-count').hidden = true;
  } else $('result-count').hidden = false;
}

function eventDetails(item) {
  const source = item.references ? item.references.map(ref => externalLink(ref.url, ref.label)).join('') : sourceLink(item);
  return `<article class="detail">
    ${meta(item)}
    <h2 id="reader-title">${esc(item.title)}</h2>
    <dl class="detail-meta">
      ${item.eventDate ? `<dt>事件日期</dt><dd>${time(item.eventDate, true)} · ${externalLink(item.dateBasis.url, item.dateBasis.label)}</dd>` : ''}
      <dt>收录日期</dt><dd>${time(item.collectedOn || item.issue, true)}</dd>
      ${item.issue && item.collectedOn && item.collectedOn !== item.issue ? `<dt>归档期次</dt><dd>${time(item.issue, true)}</dd>` : ''}
      <dt>AI 分类</dt><dd>${esc(item.category)}</dd>
      ${item.vendor ? `<dt>厂商</dt><dd>${esc(item.vendor)}</dd>` : ''}
      ${item.product ? `<dt>产品</dt><dd>${esc(item.product)}${item.products.map(product =>
        ` <a class="detail-source" href="${esc(profileRoute(product))}">查看${esc(product.name)}档案</a>`).join('')}</dd>` : ''}
    </dl>
    ${storyFigure(item)}
    <div class="detail-body">${esc(item.body)}</div>
    <div class="detail-links">${source || '<span class="unavailable">本条未附来源链接</span>'}</div>
  </article>`;
}

function posterDetails(issue, kind) {
  const path = asset(issue.posters[kind]);
  const title = dateLabel(issue.date) + '日报 · ' + posterNames[kind];
  const pages = kind.startsWith('page-')
    ? `<nav class="poster-actions" aria-label="本期图文">${posterActions(issue, false, kind)}</nav>` : '';
  return `<div class="poster-detail">
    <h2 id="reader-title">${esc(title)}</h2>
    ${pages}
    <img src="${path}" alt="${esc(title)}海报">
    ${pages}
    <a class="outline-link" href="${path}" target="_blank" rel="noopener noreferrer">${icon('Image')}打开原尺寸</a>
  </div>`;
}

function imageCredit(image) {
  return image.credit.replace('原创概念配图（imagegen）','原创插图 · AI 生成，非产品截图');
}
function figureDetails(item) {
  const title = item.product;
  const path = asset(item.image.src);
  return `<div class="poster-detail feature-zoom">
    <h2 id="reader-title">${esc(title)}</h2>
    <img src="${path}" alt="${esc(item.image.alt)}">
    <p class="figure-credit">${esc(imageCredit(item.image))}</p>
    <div class="story-links"><a class="outline-link" href="${path}" target="_blank" rel="noopener noreferrer">${icon('Image')}打开原尺寸</a>
      ${externalLink(item.source, '查看原文')}</div>
  </div>`;
}

function renderOverlay() {
  const [day, kind] = state.poster.split(':');
  const issue = issueMap.get(day);
  const event = eventMap.get(state.event);
  const poster = issue && Object.hasOwn(issue.posters, kind) ? issue.posters[kind] : null;
  const figure = eventMap.get(state.figure);
  const target = event?.id || poster || (figure?.image ? 'figure:' + figure.id : null);
  const dialog = $('reader-dialog');
  if (!target) {
    if (dialog.open) {
      dialog.close();
      if (readerOpener?.isConnected) readerOpener.focus({preventScroll:true});
    }
    currentOverlay = null;
    readerOpener = null;
    return;
  }
  if (target === currentOverlay && dialog.open) return;
  currentOverlay = target;
  dialog.classList.toggle('image-reader', !event && !poster);
  $('dialog-type').textContent = event ? '资讯详情' : poster ? '日报海报' : '资讯配图';
  $('dialog-content').innerHTML = event ? eventDetails(event) : poster ? posterDetails(issue, kind) : figureDetails(figure);
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  $('close-dialog').focus({preventScroll:true});
}

function dismiss() {
  if (history.state?.dailyNewsOverlay) history.back();
  else change(state.view, {...state, event:'', poster:'', figure:''}, {replace:true});
}

function sync() {
  if (previousHash === location.hash) return;
  previousHash = location.hash;
  const previous = state;
  state = currentRoute();
  if (!previous || previous.view !== state.view) {
    for (const panel of facetPanels) panel.querySelector('.facet-toggle').setAttribute('aria-expanded','false');
    expandFilters(!usesScope(state.view));
    const options = state.view === 'games' ? gameVendors : vendorNames;
    $('vendor-filter').innerHTML = option('', '全部厂商') + Array.from(options)
      .sort(([,a], [,b]) => collator.compare(a,b)).map(([key,value]) => option(key,value)).join('');
  }
  const changed = key => Array.isArray(state[key])
    ? state[key].length !== previous[key].length || state[key].some((value,i) => value !== previous[key][i])
    : state[key] !== previous[key];
  if (!previous || previous.view !== state.view || filterKeys.some(changed)) {
    render();
  }
  if (previous && (previous.view !== state.view || previous.profile !== state.profile)) {
    setNav(false);
    window.scrollTo(0, 0);
  }
  renderOverlay();
}

function setNav(open) {
  $('nav-toggle').setAttribute('aria-expanded', String(open));
  $('nav-toggle').setAttribute('aria-label', open ? '关闭导航' : '打开导航');
  $('nav-toggle').title = open ? '关闭导航' : '打开导航';
  $('site-sidebar').classList.toggle('nav-open', open);
}

async function copyEdition() {
  const status = $('copy-status');
  const digest = highlightDigest();
  try {
    await navigator.clipboard.writeText(digest);
    status.textContent = '已复制';
  } catch {
    const link = document.createElement('a');
    const url = URL.createObjectURL(new Blob([digest], {type:'text/plain;charset=utf-8'}));
    link.href = url;
    link.download = '今日重点_' + edition.date + '.txt';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    status.textContent = '已下载文本';
  }
  setTimeout(() => { status.textContent = ''; }, 2200);
}

function bind() {
  for (const element of document.querySelectorAll('[data-icon]')) element.innerHTML = icon(element.dataset.icon);
  $('game-nav').hidden = !gameTopic;
  $('edition-status').textContent = monitorCatalog ? '本地预览' : data.review ? '待审核预览' : '';
  $('edition-status').hidden = !$('edition-status').textContent;
  $('latest-date').dateTime = latestIssue.date;
  $('latest-date').textContent = fullDate(latestIssue.date);
  $('footer-scope').textContent = monitorCatalog || data.review ? '仅供本地审核' : '更新至 ' + fullDate(latestIssue.date);
  $('archive-total').textContent = `档案 ${data.issues.length} 期 · ${data.news.length} 条`;
  const credits = Object.values(branding.icons).filter(mark => mark.credit);
  $('brand-credits').hidden = !credits.length;
  $('brand-credit-links').innerHTML = [
    externalLink('https://github.com/lobehub/lobe-icons', 'Lobe Icons'),
    externalLink('https://lucide.dev/icons/', 'Lucide'),
    externalLink('https://github.com/simple-icons/simple-icons', 'Simple Icons'),
    ...Object.values(window.GAME_ICONS.brands).filter(mark => !mark.localSrc.endsWith('.svg'))
      .map(mark => externalLink(mark.source,mark.label)),
    ...credits.map(mark => externalLink(mark.credit, mark.label === '快手' ? '快手网站（kuaishou.com）' : mark.label + '官网')),
  ].join(' ');
  const posterIssue = data.issues.find(issue => Object.keys(issue.posters).length);
  if (posterIssue) {
    $('poster-archive').hidden = false;
    $('poster-archive').href = route('archive', {month:posterIssue.date.slice(0, 7)});
  }
  $('issue-filter').innerHTML = option('', '全部日期') + data.issues.map(issue => option(issue.date, fullDate(issue.date))).join('');

  $('review-kind').innerHTML = option('', '全部类型') + Object.entries(reviewKinds)
    .filter(([kind]) => reviews.some(review => review.kind === kind)).map(([kind, label]) => option(kind, label)).join('');

  $('search').addEventListener('input', event => { if (!event.isComposing) setFilters({q:event.target.value}, true); });
  $('search').addEventListener('compositionend', event => setFilters({q:event.target.value}, true));
  $('clear-search').addEventListener('click', () => {setFilters({q:''}, true); $('search').focus();});
  for (const [id, key] of [['issue-filter','issue'], ['vendor-filter','vendor'], ['review-kind','kind']]) {
    $(id).addEventListener('change', event => setFilters({[key]:event.target.value}));
  }
  const reset = () => usesScope(state.view) ? resetScope() : change(state.view, {catalog:state.catalog});
  $('more-filters-label').addEventListener('click', () => {
    const open = $('more-filters-label').getAttribute('aria-expanded') !== 'true';
    if (open && !narrowFilters.matches) revealFilterPanel();
    expandFilters(open);
  });
  for (const toggle of document.querySelectorAll('.facet-toggle')) {
    toggle.addEventListener('click', () => {
      toggle.setAttribute('aria-expanded', String(toggle.getAttribute('aria-expanded') !== 'true'));
      fitFacetRows();
    });
  }
  let measuredWidth;
  new ResizeObserver(([entry]) => {
    if (entry.contentRect.width === measuredWidth) return;
    measuredWidth = entry.contentRect.width;
    if (measuredWidth) fitFacetRows();
  }).observe($('filters'));
  $('sheet-close').addEventListener('click', () => expandFilters(false));
  $('sheet-apply').addEventListener('click', () => expandFilters(false));
  $('sheet-reset').addEventListener('click', () => setFilters({q:'',issue:'',vendor:'',product:''}));
  $('filter-sheet').addEventListener('cancel', event => { event.preventDefault(); expandFilters(false); });
  $('filter-sheet').addEventListener('click', event => {
    if (event.target === $('filter-sheet') && event.clientY < event.target.getBoundingClientRect().top) expandFilters(false);
  });
  narrowFilters.addEventListener('change', () => expandFilters(!usesScope(state.view)));
  document.addEventListener('keydown', event => {
    const group = event.target.closest('.mode-picker');
    if (!group || !['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
    const buttons = [...group.querySelectorAll('button')];
    const offset = event.key === 'ArrowLeft' ? -1 : 1;
    const target = buttons[event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1 :
      (buttons.indexOf(event.target) + offset + buttons.length) % buttons.length];
    event.preventDefault();
    target.focus({preventScroll:true});
    target.click();
  });
  $('clear-filters').addEventListener('click', reset);
  $('close-dialog').addEventListener('click', dismiss);
  $('nav-toggle').addEventListener('click', () => setNav($('nav-toggle').getAttribute('aria-expanded') !== 'true'));
  $('site-nav').addEventListener('click', event => {if (event.target.closest('a')) setNav(false);});
  $('global-search').addEventListener('submit', event => {
    event.preventDefault();
    change('knowledge', {q:$('global-query').value.trim()});
  });
  $('results').addEventListener('submit', event => {
    if (event.target.id !== 'ask-form') return;
    event.preventDefault();
    change('ask', {q:new FormData(event.target).get('q').trim()});
    $('ask-form')?.querySelector('input').focus({preventScroll:true});
  });
  $('results').addEventListener('change', event => {
    if (event.target.id === 'archive-month') {
      change('archive', {month:event.target.value});
      $('archive-month').focus({preventScroll:true});
    } else if (event.target.id === 'profile-version') {
      setFilters({version:event.target.value});
      $('profile-version')?.focus({preventScroll:true});
    } else {
      const fields = {'source-group':'sourceGroup'};
      const field = fields[event.target.id];
      if (field) {
        setFilters({[field]:event.target.value});
        $(event.target.id)?.focus({preventScroll:true});
      }
    }
  });
  $('reader-dialog').addEventListener('cancel', event => {event.preventDefault(); dismiss();});
  $('reader-dialog').addEventListener('click', event => {if (event.target === $('reader-dialog')) dismiss();});
  document.querySelector('.skip-link').addEventListener('click', event => {event.preventDefault(); $('main-content').focus();});

  document.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (button?.hasAttribute('data-copy-edition')) void copyEdition();
    if (button?.hasAttribute('data-feature-play')) {
      featurePaused = !featurePaused;
      renderWeekly();
      document.querySelector('[data-feature-play]')?.focus({preventScroll:true});
    }
    if (button?.hasAttribute('data-feature-step') || button?.hasAttribute('data-feature-index')) {
      const key = button.hasAttribute('data-feature-step') ? 'data-feature-step' : 'data-feature-index';
      const value = button.getAttribute(key);
      const count = weeklyItems().length;
      featureIndex = count && key === 'data-feature-step'
        ? (featureIndex + Number(value) + count) % count : Number(value);
      renderWeekly();
      document.querySelector(`[${key}="${value}"]`)?.focus({preventScroll:true});
    }
    if (button?.hasAttribute('data-span')) setFilters({span:button.dataset.span, issue:''});
    if (button?.hasAttribute('data-mode')) setFilters({mode:button.dataset.mode});
    if (button?.hasAttribute('data-catalog')) {
      setFilters({catalog:button.dataset.catalog, ...(button.dataset.catalog === 'focus' ? {vendor:''} : {})});
    }
    if (button?.hasAttribute('data-game-tab')) {
      setFilters({gameTab:button.dataset.gameTab});
      document.querySelector(`[data-game-tab="${button.dataset.gameTab}"]`)?.focus({preventScroll:true});
    }
    if (button?.dataset.facet) {
      const {facet:key,value} = button.dataset;
      const selected = new Set(state[key]);
      if (!value) selected.clear();
      else if (selected.has(value)) selected.delete(value);
      else selected.add(value);
      setFilters({[key]: [...selected]});
      const controls = document.querySelectorAll('[data-facet]');
      Array.from(controls).find(el => el.dataset.facet === key && el.dataset.value === value)?.focus({preventScroll:true});
    }
    if (button?.dataset.remove) {
      const {remove:key,value} = button.dataset;
      setFilters({[key]: value ? state[key].filter(id => id !== value) : ''});
    }
    if (button?.hasAttribute('data-reset')) reset();
    if (button?.hasAttribute('data-more')) {
      setFilters({page:state.page + 1});
      document.querySelector('[data-more]')?.focus({preventScroll:true});
    }
    if (button?.hasAttribute('data-clear-review-product')) setFilters({profile:''});
    if (button?.hasAttribute('data-jump')) {
      const section = $(button.dataset.jump);
      section?.scrollIntoView({block:'start'});
      section?.focus({preventScroll:true});
    }
    if (button?.hasAttribute('data-remove-focus')) setFilters({product:''});
    const link = event.target.closest('a[data-overlay]');
    if (link && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey && event.button === 0) {
      event.preventDefault();
      if (link.closest('.poster-detail')) {
        history.replaceState(history.state, '', link.getAttribute('href'));
      } else {
        readerOpener = link;
        history.pushState({dailyNewsOverlay:true}, '', link.getAttribute('href'));
      }
      sync();
    }
  });
  window.addEventListener('hashchange', sync);
  window.addEventListener('popstate', sync);
  reducedMotion.addEventListener('change', event => {
    if (event.matches) {
      featurePaused = true;
      if (state?.view === 'brief' && !currentOverlay) renderWeekly();
    }
  });
  window.setInterval(() => {
    const region = $('weekly-feature');
    if (!region || state?.view !== 'brief' || document.hidden || currentOverlay) return;
    const day = shanghaiDay();
    if (day !== featureDay) {
      renderWeekly(day);
      return;
    }
    const bounds = region.getBoundingClientRect();
    const count = weeklyItems(day).length;
    if (featurePaused || count < 2 || bounds.bottom <= 0 || bounds.top >= innerHeight
      || region.matches(':focus-within, :hover')) return;
    featureIndex = (featureIndex + 1) % count;
    renderWeekly(day);
  }, 5000);
  sync();
}

bind();
