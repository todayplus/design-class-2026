/* 백그라운드 — 주소창 키워드 검색(dc), 선택 글자 우클릭 검색, 크롬 사이드 패널 연결 */
importScripts('data.js', 'data26.js', 'query.js');
var IDXS = { 2027: buildIndex(DATA), 2026: buildIndex(DATA26) }, ED = 2027;
chrome.storage.local.get('ed', function (o) { ED = o && o.ed === 2026 ? 2026 : 2027; });
chrome.storage.onChanged.addListener(function (ch, area) { if (area === 'local' && ch.ed) ED = ch.ed.newValue === 2026 ? 2026 : 2027; });
var IS_WHALE = typeof whale !== 'undefined' && !!(whale.sidebarAction);

function xml(s) { return String(s).replace(/[&<>"']/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[m]; }); }
function pageUrl(q, mode) { return chrome.runtime.getURL('search.html?mode=' + (mode || 'page') + (q ? '&q=' + encodeURIComponent(q) : '')); }

chrome.runtime.onInstalled.addListener(function () {
  chrome.contextMenus.removeAll(function () {
    chrome.contextMenus.create({ id: 'dc-find', title: "디자인 물품분류에서 '%s' 찾기", contexts: ['selection'] });
  });
});

/* 우클릭: 크롬은 사이드 패널, 웨일은 사이드바, 안 되면 새 탭 */
chrome.contextMenus.onClicked.addListener(function (info, tab) {
  var q = (info.selectionText || '').replace(/\s+/g, ' ').trim().slice(0, 120);
  if (!q) return;
  if (IS_WHALE) {
    try { whale.sidebarAction.show({ url: pageUrl(q, 'panel') }); return; } catch (e) { /* 새 탭으로 */ }
  } else if (chrome.sidePanel && chrome.sidePanel.open && tab && tab.windowId != null) {
    // 사용자 동작 안에서 바로 열어야 하므로 await 없이 먼저 연다
    chrome.sidePanel.open({ windowId: tab.windowId }).then(function () {
      return chrome.storage.session.set({ pendingQ: { q: q, t: Date.now() } });
    }).catch(function () { chrome.tabs.create({ url: pageUrl(q) }); });
    return;
  }
  chrome.tabs.create({ url: pageUrl(q) });
});

/* 주소창: dc + 스페이스 + 검색식 */
chrome.omnibox.setDefaultSuggestion({ description: '디자인 물품분류 검색식 입력 — 예: 의자*(유아+차량)*!흔들' });
chrome.omnibox.onInputChanged.addListener(function (text, suggest) {
  var t = text.trim();
  if (!t) { chrome.omnibox.setDefaultSuggestion({ description: '디자인 물품분류 검색식 입력 — 예: 의자*(유아+차량)*!흔들' }); suggest([]); return; }
  var R = searchIdx(IDXS[ED], t), r = rankResults(R.r, t);
  chrome.omnibox.setDefaultSuggestion({
    description: '<match>' + xml(t) + '</match> — ' + ED + '판 ' + (R.Q.e ? r.length.toLocaleString() + '건' : '검색어 없음') + ' <dim>(Enter: 결과 전체 보기)</dim>'
  });
  suggest(r.slice(0, 8).map(function (d) {
    return {
      content: d.ko + ' [제' + d.c + '류-' + d.g + '군]',
      description: '<match>' + xml(d.ko) + '</match>' + (d.en ? ' <dim>' + xml(d.en) + '</dim>' : '') + ' — <url>제' + d.c + '류 ' + d.g + '군</url>'
    };
  }));
});
chrome.omnibox.onInputEntered.addListener(function (text, disposition) {
  var m = /\[제(\d+)류-(\d+)군\]\s*$/.exec(text);
  var url = m ? webLink(+m[1], m[2], ED) : pageUrl(text.trim());
  if (disposition === 'currentTab') chrome.tabs.update({ url: url });
  else chrome.tabs.create({ url: url, active: disposition !== 'newBackgroundTab' });
});
