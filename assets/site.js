'use strict';

const $ = id => document.getElementById(id);
const data = window.DAILY_NEWS;
const icons = window.NEWS_ICONS || {};
const issueMap = new Map(data.issues.map(issue => [issue.date, issue]));
const latestIssue = data.issues[0];
const archiveMonths = new Set(data.issues.map(issue => issue.date.slice(0, 7)));
const eventMap = new Map(data.news.map(item => [item.id, item]));
const catMap = new Map(data.categories.map(category => [category.id, category]));
const shownCategories = data.categories.filter(category => data.news.some(item => item.category === category.id));
const vendorNames = new Map();
const collator = new Intl.Collator('zh-CN', {sensitivity: 'base', numeric: true});
const dateLabel = day => Number(day.slice(5, 7)) + '月' + Number(day.slice(8, 10)) + '日';
const fullDate = day => day.replaceAll('-', '.');
const normalize = text => text.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
const views = {
  brief: ['三分钟速览', '最新一期'],
  news: ['资讯动态', 'AI NEWS / 日报'],
  products: ['厂商与产品', 'DIRECTORY / 产业目录'],
  archive: ['日报归档', 'ARCHIVE / 历史期次'],
};
const posterNames = {illustrated:'清新插画版', professional:'蓝绿专业版'};
const filterKeys = ['q', 'issue', 'category', 'vendor', 'product', 'mode', 'topic', 'month'];
let state, previousHash, readerOpener, currentOverlay;

for (const item of data.news) {
  item.vendors = item.vendor.split(/\s+\/\s+/).filter(Boolean).map(name => {
    const key = normalize(name);
    if (!vendorNames.has(key)) vendorNames.set(key, name);
    return key;
  });
  item.searchText = normalize([item.title, item.body, item.vendor, item.product, item.category, catMap.get(item.category).label].join(' '));
  item.isXR = item.category === 'AI硬件' || /\b(?:XR|AR|VR|MR|PICO)\b|眼镜|头显|空间计算/i.test(item.title + ' ' + item.product);
}
const products = new Set(data.news.map(item => item.product).filter(Boolean));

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
  for (const key of [...filterKeys, 'event', 'poster']) {
    if (fields[key] && !(key === 'mode' && fields[key] === 'all')) params.set(key, fields[key]);
  }
  return '#' + view + (params.size ? '?' + params : '');
}

function currentRoute() {
  const [view, search] = location.hash.slice(1).split('?');
  const params = new URLSearchParams(search || '');
  const find = (key, registry) => registry.has(params.get(key)) ? params.get(key) : '';
  return {
    view: Object.hasOwn(views, view) ? view : 'brief',
    q: (params.get('q') || '').slice(0, 160),
    issue: find('issue', issueMap),
    category: find('category', catMap),
    vendor: find('vendor', vendorNames),
    product: find('product', products),
    mode: params.get('mode') === 'highlights' ? 'highlights' : 'all',
    topic: params.get('topic') === 'xr' ? 'xr' : '',
    month: find('month', archiveMonths),
    event: find('event', eventMap),
    poster: params.get('poster') || '',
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

function setFilters(patch, replace = false) {
  change(state.view, {...state, ...patch, event:'', poster:''}, {replace});
}

function option(value, label) {
  return `<option value="${esc(value)}">${esc(label)}</option>`;
}

function issueRoute(day) { return route('news', {issue:day}); }
function eventRoute(event) { return route(state.view, {...state, event:event.id, poster:''}); }
function posterRoute(issue, kind) { return route(state.view, {...state, event:'', poster:issue.date + ':' + kind}); }
function time(day, long = false) {
  return `<time datetime="${day}">${long ? fullDate(day) : dateLabel(day)}</time>`;
}

function matches(item, omitCategory = false) {
  if (state.issue && item.issue !== state.issue) return false;
  if (state.vendor && !item.vendors.includes(state.vendor)) return false;
  if (state.view !== 'news') return normalize(state.q).split(' ').every(term => item.searchText.includes(term));
  return (omitCategory || !state.category || state.category === item.category)
    && (!state.product || item.product === state.product)
    && (!state.topic || item.isXR)
    && (state.mode !== 'highlights' || item.highlight)
    && normalize(state.q).split(' ').every(term => item.searchText.includes(term));
}

function sourceLink(item) {
  if (!item.source || !/^https?:\/\//i.test(item.source)) return '';
  const url = new URL(item.source);
  const label = url.pathname === '/' && !url.search ? '官网入口' : '查看来源';
  return `<a class="plain-link source-link" href="${esc(url.href)}" target="_blank" rel="noopener noreferrer">${icon('Link2')}${label}</a>`;
}

function meta(item) {
  const category = catMap.get(item.category);
  return `<div class="story-meta">
    <span class="category-label tone-${category.tone}">${esc(category.label)}</span>
    ${item.vendor ? `<span class="vendor-name">${esc(item.vendor)}</span>` : ''}
    ${item.highlight ? '<span class="highlight-label">精选</span>' : ''}
  </div>`;
}

function newsRow(item) {
  const detail = esc(eventRoute(item));
  return `<article class="story" data-event-id="${item.id}">
    ${meta(item)}
    <h3><a href="${detail}" data-overlay>${esc(item.title)}</a></h3>
    <p class="excerpt">${esc(item.body.replace(/\s+/g, ' '))}</p>
    <div class="story-links">
      <a class="plain-link" href="${detail}" data-overlay>阅读全文</a>
      ${sourceLink(item)}
    </div>
  </article>`;
}

function emptyState(isProducts = false) {
  return `<div class="no-results">
    <h2>未找到匹配的${isProducts ? '产品' : '资讯'}</h2>
    <p>可换一个关键词，或扩大筛选范围。</p>
    <button class="text-button" type="button" data-reset>清除筛选</button>
  </div>`;
}

function renderNews(rows) {
  if (!rows.length) return emptyState();
  return data.issues.filter(issue => rows.some(item => item.issue === issue.date)).map(issue => {
    const group = rows.filter(item => item.issue === issue.date);
    return `<section class="issue-group" aria-label="${dateLabel(issue.date)}日报">
      <div class="issue-heading"><h2>${time(issue.date)}收录</h2><span>${group.length} 条</span></div>
      ${group.map(newsRow).join('')}
    </section>`;
  }).join('');
}

function storyFigure(item, compact = false) {
  const figure = item.image;
  if (!figure) return '';
  const path = esc(figure.src);
  return `<figure class="story-figure${compact ? ' story-thumb' : ''}">
    <a href="${path}" target="_blank" rel="noopener noreferrer" aria-label="查看${esc(item.product)}配图大图">
      <img src="${path}" alt="${esc(figure.alt)}" loading="lazy" decoding="async">
    </a>
    <figcaption>${esc(compact ? figure.label : figure.credit)}</figcaption>
  </figure>`;
}

function renderBrief() {
  const issue = latestIssue;
  const rows = data.news.filter(item => item.issue === issue.date);
  const highlights = rows.filter(item => item.highlight).slice(0, 3);
  const related = data.news.filter(item => item.isXR);
  const relatedToday = rows.filter(item => item.isXR);
  const cover = posterCover(issue);
  return `<div class="brief-layout">
    <section class="brief-main" aria-labelledby="brief-title">
      <div class="brief-heading"><h2 id="brief-title">本期重点</h2><span>${highlights.length} 条</span></div>
      <ol class="brief-list">${highlights.map((item, index) => `<li class="brief-item">
        <span class="brief-number" aria-hidden="true">${String(index + 1).padStart(2, '0')}</span>
        <article class="brief-article${item.image ? ' has-image' : ''}">
          <div class="brief-copy">
            ${meta(item)}
            <h3><a href="${esc(eventRoute(item))}" data-overlay>${esc(item.title)}</a></h3>
            <p>${esc(item.change || item.body.split(/(?<=[。！？])/u)[0])}</p>
            <div class="story-links"><a class="plain-link" href="${esc(eventRoute(item))}" data-overlay>阅读全文</a>${sourceLink(item)}</div>
          </div>
          ${storyFigure(item, true)}
        </article>
      </li>`).join('')}</ol>
      ${highlights.length ? '' : '<p class="brief-empty">本期暂无精选。</p>'}
      <div class="brief-actions">
        <a class="outline-link" href="${esc(issueRoute(issue.date))}">${icon('Newspaper')}阅读本期全部 ${issue.count} 条</a>
        <a class="plain-link" href="#archive">${icon('CalendarDays')}查看往期</a>
      </div>
    </section>
    <aside class="brief-rail" aria-label="专题与本期栏目">
      <section class="brief-side-section">
        <div class="brief-heading"><h2>硬件与 XR</h2></div>
        <p>${relatedToday.length ? `本期 ${relatedToday.length} 条 · 归档 ${related.length} 条` : `本期暂无收录 · 归档 ${related.length} 条`}</p>
        <a class="plain-link" href="${esc(route('news', {topic:'xr'}))}">查看硬件与 XR 动态</a>
      </section>
      <section class="brief-side-section">
        <div class="brief-heading"><h2>本期栏目</h2></div>
        <ul class="brief-sections">${shownCategories.map(category => {
          const count = rows.filter(item => item.category === category.id).length;
          const href = route('news', {issue:issue.date, category:category.id});
          return count ? `<li><a class="issue-link" href="${esc(href)}">${esc(category.label)}<span>${count} 条</span></a></li>` : '';
        }).join('')}</ul>
      </section>
      ${cover ? `<section class="brief-side-section">
        <div class="brief-heading"><h2>本期海报</h2></div>
        ${cover}${posterActions(issue, true)}
      </section>` : ''}
    </aside>
  </div>`;
}

function renderCategories() {
  const scope = data.news.filter(item => matches(item, true));
  const button = (id, label, tone, count) => `<button type="button" class="category-button tone-${tone}" data-category="${esc(id)}"
    aria-pressed="${state.category === id}"><span class="category-name"><span class="category-dot" aria-hidden="true"></span>${esc(label)}</span>
    <span class="category-count">${count}</span></button>`;
  $('categories').innerHTML = button('', '全部分类', 'green', scope.length)
    + shownCategories.map(category => button(category.id, category.label, category.tone,
      scope.filter(item => item.category === category.id).length)).join('');
}

function posterCover(issue) {
  const kind = Object.keys(issue.posters)[0];
  if (!kind) return '';
  return `<a class="daily-cover" href="${esc(posterRoute(issue, kind))}" data-overlay aria-label="预览${dateLabel(issue.date)}${posterNames[kind]}海报">
    <img src="${esc(issue.posters[kind])}" alt="${dateLabel(issue.date)}日报海报局部" loading="lazy" decoding="async">
  </a>`;
}

function posterActions(issue, compact = false) {
  return Object.keys(issue.posters).map(kind => `<a class="outline-link" href="${esc(posterRoute(issue, kind))}" data-overlay>
    ${icon('Image')}${compact ? (kind === 'illustrated' ? '插画版' : '专业版') : posterNames[kind]}</a>`).join('');
}

function renderRail() {
  const issue = issueMap.get(state.issue) || latestIssue;
  const posters = Object.keys(issue.posters).length;
  $('right-rail').innerHTML = `${posters ? `<div class="rail-heading">${icon('Image')}<h2>日报海报</h2></div>
    ${posterCover(issue)}
    <div class="cover-caption">${time(issue.date, true)} <span>${issue.count} 条资讯</span></div>
    <div class="poster-actions">${posterActions(issue, true)}</div>` : ''}
    <div class="rail-heading rail-subhead">${icon('CalendarDays')}<h2>按期阅读</h2></div>
    <nav class="issue-links" aria-label="近期日报">${data.issues.slice(0, 5).map(entry => `<a class="issue-link" href="${esc(issueRoute(entry.date))}"${state.issue === entry.date ? ' aria-current="true"' : ''}>
      ${time(entry.date)}<span>${entry.count} 条</span></a>`).join('')}</nav>`;
}

function renderProducts(rows) {
  const groups = new Map();
  for (const item of rows) {
    if (!item.product) continue;
    const label = item.vendor || '其他';
    const parts = groups.get(label) || new Map();
    parts.set(item.product, (parts.get(item.product) || 0) + 1);
    groups.set(label, parts);
  }
  if (!groups.size) return {html:emptyState(true), count:0};
  const html = Array.from(groups).sort(([a], [b]) => collator.compare(a, b)).map(([vendor, parts]) => `
    <section class="product-company">
      <h2>${icon('Building2')}${esc(vendor)}</h2>
      <div class="product-list">${Array.from(parts).sort(([a], [b]) => collator.compare(a, b)).map(([product, count]) => `<a class="product-name" href="${esc(route('news', {issue:state.issue, vendor:state.vendor || '', product}))}">
        <span>${esc(product)}</span><small>${count} 条动态</small>
      </a>`).join('')}</div>
    </section>`).join('');
  return {html, count:new Set(rows.map(item => item.product).filter(Boolean)).size};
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
  return !!(state.q || state.issue || state.category || state.vendor || state.product || state.topic);
}

function render() {
  const [title, kicker] = views[state.view];
  $('page-title').textContent = title;
  const isBrief = state.view === 'brief';
  $('page-kicker').textContent = isBrief ? kicker + ' · ' + fullDate(latestIssue.date) : kicker;
  $('edition-range').textContent = isBrief ? '' : fullDate(data.issues.at(-1).date) + ' 至 ' + fullDate(latestIssue.date);
  $('edition-count').textContent = isBrief ? `本期 ${latestIssue.count} 条` : `${data.issues.length} 期 · ${data.news.length} 条`;
  $('workspace').dataset.view = state.view;
  for (const link of document.querySelectorAll('[data-view-link]')) {
    if (link.dataset.viewLink === state.view) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  const isNews = state.view === 'news', isArchive = state.view === 'archive';
  $('filters').hidden = isArchive || isBrief;
  $('list-toolbar').hidden = isArchive || isBrief;
  $('left-rail').hidden = !isNews;
  $('right-rail').hidden = !isNews;
  $('mode-picker').hidden = !isNews;
  $('category-wrap').hidden = !isNews;
  $('clear-filters').hidden = !clearButtonVisible();
  $('clear-search').hidden = !state.q;
  if ($('search').value !== state.q) $('search').value = state.q;
  $('issue-filter').value = state.issue;
  $('category-filter').value = state.category;
  $('vendor-filter').value = state.vendor;
  const activeFilter = state.product ? `产品：${state.product}` : state.topic ? '专题：硬件与 XR' : '';
  $('active-product').hidden = !isNews || !activeFilter;
  $('active-product').innerHTML = isNews && activeFilter ? `<span>${esc(activeFilter)}</span>
    <button class="icon-button" type="button" data-remove-focus aria-label="取消当前筛选" title="取消当前筛选">${icon('X')}</button>` : '';
  for (const button of $('mode-picker').querySelectorAll('button')) {
    button.setAttribute('aria-pressed', String(button.dataset.mode === state.mode));
  }

  if (isBrief) {
    $('results').innerHTML = renderBrief();
    return;
  }
  if (isArchive) {
    $('results').innerHTML = renderArchive();
    return;
  }
  const rows = data.news.filter(item => matches(item));
  if (isNews) {
    renderCategories();
    renderRail();
    $('result-count').textContent = rows.length + ' 条资讯';
    $('results').innerHTML = renderNews(rows);
  } else {
    const listing = renderProducts(rows);
    $('result-count').textContent = listing.count + ' 项产品';
    $('results').innerHTML = listing.html;
  }
}

function eventDetails(item) {
  const source = sourceLink(item);
  return `<article class="detail">
    ${meta(item)}
    <h2 id="reader-title">${esc(item.title)}</h2>
    <dl class="detail-meta">
      <dt>收录期次</dt><dd><a class="detail-source" href="${esc(issueRoute(item.issue))}">${time(item.issue, true)}</a></dd>
      ${item.collectedOn && item.collectedOn !== item.issue ? `<dt>搜集日期</dt><dd>${time(item.collectedOn, true)}</dd>` : ''}
      <dt>AI 分类</dt><dd>${esc(item.category)}</dd>
      ${item.vendor ? `<dt>厂商</dt><dd>${esc(item.vendor)}</dd>` : ''}
      ${item.product ? `<dt>产品</dt><dd>${esc(item.product)}</dd>` : ''}
    </dl>
    ${storyFigure(item)}
    <div class="detail-body">${esc(item.body)}</div>
    <div class="detail-links">${source || '<span class="unavailable">本条未附来源链接</span>'}</div>
  </article>`;
}

function posterDetails(issue, kind) {
  const path = esc(issue.posters[kind]);
  const title = dateLabel(issue.date) + '日报 · ' + posterNames[kind];
  return `<div class="poster-detail">
    <h2 id="reader-title">${esc(title)}</h2>
    <img src="${path}" alt="${esc(title)}海报">
    <a class="outline-link" href="${path}" target="_blank" rel="noopener noreferrer">${icon('Image')}打开原尺寸</a>
  </div>`;
}

function renderOverlay() {
  const [day, kind] = state.poster.split(':');
  const issue = issueMap.get(day);
  const event = eventMap.get(state.event);
  const poster = issue && Object.hasOwn(issue.posters, kind) ? issue.posters[kind] : null;
  const target = event ? event.id : poster;
  const dialog = $('reader-dialog');
  if (!target) {
    if (dialog.open) {
      dialog.close();
      if (readerOpener?.isConnected) readerOpener.focus();
    }
    currentOverlay = null;
    readerOpener = null;
    return;
  }
  if (target === currentOverlay && dialog.open) return;
  currentOverlay = target;
  $('dialog-type').textContent = event ? '资讯详情' : '日报海报';
  $('dialog-content').innerHTML = event ? eventDetails(event) : posterDetails(issue, kind);
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  $('close-dialog').focus({preventScroll:true});
}

function dismiss() {
  if (history.state?.dailyNewsOverlay) history.back();
  else change(state.view, {...state, event:'', poster:''}, {replace:true});
}

function sync() {
  if (previousHash === location.hash) return;
  previousHash = location.hash;
  const previous = state;
  state = currentRoute();
  if (!previous || previous.view !== state.view || filterKeys.some(key => state[key] !== previous[key])) {
    render();
  }
  if (previous && previous.view !== state.view) window.scrollTo(0, 0);
  renderOverlay();
}

function bind() {
  for (const element of document.querySelectorAll('[data-icon]')) element.innerHTML = icon(element.dataset.icon);
  $('edition-status').textContent = data.review ? '待审核预览' : '资讯归档';
  $('footer-scope').textContent = data.review ? '仅供本地审核' : '按收录期次归档';
  $('issue-filter').innerHTML = option('', '全部期次') + data.issues.map(issue => option(issue.date, fullDate(issue.date))).join('');
  $('vendor-filter').innerHTML = option('', '全部厂商') + Array.from(vendorNames).sort(([,a], [,b]) => collator.compare(a, b)).map(([key, value]) => option(key, value)).join('');
  $('category-filter').innerHTML = option('', '全部分类') + shownCategories.map(category => option(category.id, category.label)).join('');

  $('search').addEventListener('input', event => { if (!event.isComposing) setFilters({q:event.target.value}, true); });
  $('search').addEventListener('compositionend', event => setFilters({q:event.target.value}, true));
  $('clear-search').addEventListener('click', () => {setFilters({q:''}, true); $('search').focus();});
  for (const [id, key] of [['issue-filter','issue'], ['vendor-filter','vendor'], ['category-filter','category']]) {
    $(id).addEventListener('change', event => setFilters({[key]:event.target.value}));
  }
  $('clear-filters').addEventListener('click', () => change(state.view, {}));
  $('close-dialog').addEventListener('click', dismiss);
  $('results').addEventListener('change', event => {
    if (event.target.id === 'archive-month') {
      change('archive', {month:event.target.value});
      $('archive-month').focus({preventScroll:true});
    }
  });
  $('reader-dialog').addEventListener('cancel', event => {event.preventDefault(); dismiss();});
  $('reader-dialog').addEventListener('click', event => {if (event.target === $('reader-dialog')) dismiss();});
  document.querySelector('.skip-link').addEventListener('click', event => {event.preventDefault(); $('main-content').focus();});

  document.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (button?.hasAttribute('data-mode')) setFilters({mode:button.dataset.mode});
    if (button?.hasAttribute('data-category')) {
      const id = button.dataset.category;
      setFilters({category:id});
      Array.from($('categories').children).find(control => control.dataset.category === id)?.focus({preventScroll:true});
    }
    if (button?.hasAttribute('data-reset')) change(state.view, {});
    if (button?.hasAttribute('data-remove-focus')) setFilters({[state.product ? 'product' : 'topic']:''});
    const link = event.target.closest('a[data-overlay]');
    if (link && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey && event.button === 0) {
      event.preventDefault();
      readerOpener = link;
      history.pushState({dailyNewsOverlay:true}, '', link.getAttribute('href'));
      sync();
    }
  });
  window.addEventListener('hashchange', sync);
  window.addEventListener('popstate', sync);
  sync();
}

bind();
