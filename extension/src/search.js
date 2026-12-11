/* 검색 화면 — 툴바 팝업(mode=popup), 사이드 패널·웨일 사이드바(mode=panel), 새 탭(mode=page) 공용 */
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var P = new URLSearchParams(location.search);
  var MODE = P.get('mode') || 'page';
  document.documentElement.dataset.mode = MODE;
  var ED = 2027, CUR = DATA, IDX = [], byCls = {};
  function useEd(y) {
    ED = y === 2026 && typeof DATA26 !== 'undefined' ? 2026 : 2027;
    CUR = ED === 2026 ? DATA26 : DATA;
    IDX = buildIndex(CUR); byCls = {}; CUR.forEach(function (c) { byCls[c.no] = c; });
    document.querySelectorAll('.edsw button').forEach(function (b) { b.classList.toggle('on', +b.dataset.ed === ED); });
    document.getElementById('edY').textContent = ED;
    document.title = '디자인 물품분류 검색 ' + ED;
  }
  useEd(2027);
  var STEP = MODE === 'popup' ? 100 : 200;
  var S = { q: P.get('q') || '', cls: 0, lim: STEP, view: 0 };
  var recent = [];
  var q = $('#q'), out = $('#out'), hint = $('#hint');
  var HAS_PANEL = !!(chrome.sidePanel && chrome.sidePanel.open) && MODE === 'popup';
  var winId = null;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[m]; }); }
  function hl(s, re) {
    if (!s) return '';
    if (!re) return esc(s);
    re.lastIndex = 0;
    return s.split(re).map(function (p, i) { return i % 2 ? '<mark>' + esc(p) + '</mark>' : esc(p); }).join('');
  }
  function toast(m) { var t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(function () { t.classList.remove('show'); }, 1500); }
  function copy(txt) {
    navigator.clipboard.writeText(txt).then(function () { toast('복사됨: ' + txt); }, function () {
      var a = document.createElement('textarea'); a.value = txt; document.body.appendChild(a); a.select();
      document.execCommand('copy'); a.remove(); toast('복사됨: ' + txt);
    });
  }
  function openUrl(url) { chrome.tabs.create({ url: url }); if (MODE === 'popup') window.close(); }
  function cgLabel(c, g) { return '제' + c + '류 ' + g + '군'; }

  var QHELP = '검색식: <code>+</code> 또는 · <code>*</code> 그리고 · <code>!</code> 제외 · <code>( )</code> 묶기 · <code>"…"</code> 구절 · 띄어쓰기는 그리고';
  function setHint(Q) {
    var read = Q && Q.e && Q.ops ? '해석: <b>' + esc(showQ(Q.e)) + '</b>' : '';
    if (Q && Q.W.length) {
      hint.className = 'hint warn';
      hint.innerHTML = esc(Q.W.filter(function (w, i) { return Q.W.indexOf(w) === i; }).join(' · ')) + (read ? ' · ' + read : '');
    } else { hint.className = 'hint'; hint.innerHTML = read || QHELP; }
  }

  function row(d, re) {
    var cg = cgLabel(d.c, d.g);
    return '<div class="row"><div class="nm"><b>' + hl(d.ko, re) + '</b>' + (d.en ? '<small>' + hl(d.en, re) + '</small>' : '') + '</div>' +
      '<div class="acts">' +
      '<button class="ib cg" data-copy="' + esc(cg) + '" title="류·군 복사 (' + esc(cg) + ')">' + d.c + '-' + d.g + '</button>' +
      '<button class="ib" data-copy="' + esc(d.ko) + '" title="물품명 복사">⧉</button>' +
      '<button class="ib" data-open="' + esc(webLink(d.c, d.g, ED)) + '" title="웹앱에서 이 군 보기">↗</button>' +
      '</div></div>';
  }

  function viewSearch() {
    var R = searchIdx(IDX, S.q), Q = R.Q;
    setHint(Q);
    if (!Q.e) return '<div class="empty">검색어를 입력하세요.</div>';
    var all = rankResults(R.r, S.q), re = hlRegex(Q.e);
    var dist = {}; all.forEach(function (d) { dist[d.c] = (dist[d.c] || 0) + 1; });
    if (S.cls && !dist[S.cls]) S.cls = 0;
    var r = S.cls ? all.filter(function (d) { return d.c === S.cls; }) : all;
    var cls = Object.keys(dist).map(Number).sort(function (a, b) { return a - b; });
    var h = '<div class="meta"><b>' + all.length.toLocaleString() + '건</b><span>· ' + ED + '판</span>' + (S.cls ? '<span>· 제' + S.cls + '류 ' + r.length + '건</span>' : '') + '</div>';
    if (cls.length > 1) {
      h += '<div class="chips"><button class="chip' + (S.cls ? '' : ' on') + '" data-fcls="0">전체<b>' + all.length + '</b></button>' +
        cls.map(function (c) { return '<button class="chip' + (S.cls === c ? ' on' : '') + '" data-fcls="' + c + '" title="' + esc(byCls[c].name) + '">제' + c + '류<b>' + dist[c] + '</b></button>'; }).join('') + '</div>';
    }
    if (!r.length) return h + '<div class="empty">‘' + esc(S.q) + '’ 검색 결과가 없습니다.</div>';
    h += r.slice(0, S.lim).map(function (d) { return row(d, re); }).join('');
    if (r.length > S.lim) h += '<button class="more" data-more>더 보기 (' + (r.length - S.lim).toLocaleString() + '건 남음)</button>';
    return h;
  }

  function edNote() {
    var pre = new Date() < new Date(2027, 0, 1);
    if (ED === 2027 && pre) return '<div class="ednote">2027판은 <b>2027. 1. 1. 이후 출원분</b>부터 적용됩니다. 2026. 12. 31.까지 출원하는 건은 2026판을 보세요.<button data-ed="2026">2026판 보기</button></div>';
    if (ED === 2026) return '<div class="ednote">2026판 — <b>2026. 12. 31.까지 출원분</b>에 적용됩니다. 2027. 1. 1. 이후 출원분은 2027판을 보세요.<button data-ed="2027">2027판 보기</button></div>';
    return '';
  }
  function viewHome() {
    setHint(null);
    var h = edNote();
    if (recent.length) h += '<h3>최근 검색</h3><div class="recent">' + recent.map(function (r) { return '<button class="chip" data-q="' + esc(r) + '">' + esc(r) + '</button>'; }).join('') + '</div>';
    h += '<h3>' + ED + '판 물품류 (제1류 ~ 제31류) · ★ 일부심사 대상</h3><div class="grid">' + CUR.map(function (c) {
      return '<button class="cc" data-cls="' + c.no + '"><span class="seal">' + pad2(c.no) + '</span><span>' + esc(c.name) + (c.exam ? ' <span class="ex">★</span>' : '') + '</span></button>';
    }).join('') + '</div>';
    h += '<footer>출처: ' + EDS[ED].notice + ' 「물품류별 물품목록」(로카르노 분류 ' + EDS[ED].locarno + ', ' + EDS[ED].from + ' 시행 · ' + EDS[ED].applies + ') · 참조용이며 최종 분류는 지식재산처 판단에 따릅니다.</footer>';
    return h;
  }

  function viewClass(no) {
    setHint(null);
    var c = byCls[no]; if (!c) return viewHome();
    var n = c.groups.reduce(function (s, g) { return s + g.items.length; }, 0);
    return '<button class="back" data-home>← 류 목록</button>' +
      '<div class="chd"><span class="seal">' + pad2(no) + '</span><div><h2>' + esc(c.name) + '</h2><span style="color:var(--muted);font-size:11.5px">군 ' + c.groups.length + ' · 물품 ' + n.toLocaleString() + (c.exam ? ' · <span class="ex">★ 디자인일부심사등록출원 대상</span>' : '') + '</span></div></div>' +
      (c.note ? '<div class="note">※ ' + esc(c.note) + '</div>' : '') +
      c.groups.map(function (g, gi) {
        return '<details' + (c.groups.length === 1 ? ' open' : '') + '><summary><span class="gno">' + g.no + '군</span><span class="gr">' + esc(g.range || '') + '</span><span class="n">' + g.items.length + '</span>' +
          '<button class="ib cg" data-copy="' + esc(cgLabel(no, g.no)) + '" title="류·군 복사">⧉</button></summary>' +
          (g.note ? '<div class="note" style="margin:0 10px 8px">※ ' + esc(g.note) + '</div>' : '') +
          g.items.map(function (it, i) { return row({ ko: it.ko, en: it.en || '', c: no, g: g.no, gi: gi, i: i }, null); }).join('') +
          '</details>';
      }).join('');
  }

  function render() {
    out.innerHTML = S.q.trim() ? viewSearch() : S.view ? viewClass(S.view) : viewHome();
  }

  function setQ(v, keepCursor) {
    S.q = v; S.cls = 0; S.lim = STEP;
    if (q.value !== v) q.value = v;
    if (v.trim()) S.view = 0;
    render(); out.scrollTop = 0; window.scrollTo(0, 0);
    if (!keepCursor) q.focus();
  }

  /* 최근 검색 */
  var saveT = null;
  function remember(v) {
    v = (v || '').trim(); if (!v) return;
    recent = [v].concat(recent.filter(function (x) { return x !== v; })).slice(0, 10);
    chrome.storage.local.set({ recent: recent });
  }

  q.addEventListener('input', function () {
    setQ(q.value, true);
    clearTimeout(saveT);
    saveT = setTimeout(function () { var R = searchIdx(IDX, q.value); if (R.r.length) remember(q.value); }, 1500);
  });
  q.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { clearTimeout(saveT); remember(q.value); }
    if (e.key === 'Escape' && q.value) { e.preventDefault(); setQ(''); }
  });

  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-copy],[data-open],[data-fcls],[data-more],[data-cls],[data-home],[data-q],[data-ed]');
    if (!t) return;
    if (t.hasAttribute('data-ed')) { setEd(+t.getAttribute('data-ed'), true); return; }
    if (t.hasAttribute('data-copy')) { e.preventDefault(); e.stopPropagation(); copy(t.getAttribute('data-copy')); return; }
    if (t.hasAttribute('data-open')) { openUrl(t.getAttribute('data-open')); return; }
    if (t.hasAttribute('data-fcls')) { S.cls = +t.getAttribute('data-fcls'); S.lim = STEP; render(); return; }
    if (t.hasAttribute('data-more')) { S.lim += STEP; render(); return; }
    if (t.hasAttribute('data-cls')) { S.view = +t.getAttribute('data-cls'); render(); window.scrollTo(0, 0); return; }
    if (t.hasAttribute('data-home')) { S.view = 0; setQ(''); return; }
    if (t.hasAttribute('data-q')) { setQ(t.getAttribute('data-q')); }
  });

  /* 팝업 폭 — 560 → 720 → 800 (저장) */
  var WIDTHS = [560, 720, 800], popW = 720;
  function setW(w, say) {
    popW = w; document.documentElement.style.setProperty('--pw', w + 'px');
    $('#bWide').title = '창 폭 바꾸기 (지금 ' + w + 'px)';
    if (say) toast('창 폭 ' + w + 'px');
  }
  if (MODE === 'popup') {
    $('#bWide').hidden = false;
    chrome.storage.local.get('popW', function (o) { if (o && WIDTHS.indexOf(o.popW) >= 0) setW(o.popW); });
    $('#bWide').addEventListener('click', function () {
      var w = WIDTHS[(WIDTHS.indexOf(popW) + 1) % WIDTHS.length];
      setW(w, true); chrome.storage.local.set({ popW: w });
    });
  }

  /* 머리 버튼 */
  if (MODE === 'page') $('#bTab').hidden = true;
  $('#bTab').addEventListener('click', function () {
    openUrl(chrome.runtime.getURL('search.html?mode=page' + (S.q ? '&q=' + encodeURIComponent(S.q) : '')));
  });
  $('#bWeb').addEventListener('click', function () { openUrl(webLink(S.view || 0, null, ED)); });
  if (HAS_PANEL) {
    $('#bPanel').hidden = false;
    chrome.windows.getCurrent(function (w) { winId = w && w.id; });
    $('#bPanel').addEventListener('click', function () {
      if (winId == null) return;
      // 사용자 클릭 안에서 바로 열어야 함 → 검색어는 열고 나서 넘김
      chrome.sidePanel.open({ windowId: winId }).then(function () {
        return chrome.storage.session.set({ pendingQ: { q: S.q, t: Date.now() } });
      }).then(function () { window.close(); }, function () { toast('사이드 패널을 열 수 없습니다'); });
    });
  }

  /* 우클릭 메뉴·팝업에서 넘겨준 검색어 받기 (사이드 패널·사이드바) */
  function takePending(v) {
    if (!v || !v.q || Date.now() - v.t > 15000) return;
    chrome.storage.session.remove('pendingQ');
    setQ(v.q);
  }
  if (MODE === 'panel' && chrome.storage.session) {
    chrome.storage.session.get('pendingQ', function (o) { takePending(o && o.pendingQ); });
    chrome.storage.onChanged.addListener(function (ch, area) { if (area === 'session' && ch.pendingQ) takePending(ch.pendingQ.newValue); });
  }

  /* 판 전환 — 2026판 데이터(data26.js)는 처음 고를 때 불러옴. 고른 판은 주소창 검색(dc)과 함께 씀 */
  function loadData26(cb) {
    if (typeof DATA26 !== 'undefined') return cb();
    var t = document.createElement('script'); t.src = 'data26.js'; t.onload = cb;
    t.onerror = function () { toast('2026판을 불러오지 못했습니다'); }; document.head.appendChild(t);
  }
  function setEd(y, save) {
    function go() {
      useEd(y); S.cls = 0; S.lim = STEP;
      if (S.view && !byCls[S.view]) S.view = 0;
      render();
      if (save) { chrome.storage.local.set({ ed: ED }); toast(ED + '판 — ' + EDS[ED].applies); }
    }
    if (y === 2026) loadData26(go); else go();
  }
  chrome.storage.local.get(['recent', 'ed'], function (o) {
    recent = (o && o.recent) || [];
    if (o && o.ed === 2026) setEd(2026, false); else if (!S.q) render();
  });
  q.value = S.q;
  render();
  setTimeout(function () { q.focus(); }, 30);
})();
