/* 디자인 물품분류 검색식 엔진 — 웹앱(index.html)과 같은 문법
   +  또는(OR)    *  그리고(AND)    !  제외(NOT)    ( ) 묶기    "…" 구절    띄어쓰기 = 그리고
   영문 대문자 AND·OR·NOT 도 같은 뜻. 계산 순서는 ! → * → +.
   대상: 물품명(한글)·영문명·군 범위. 띄어쓰기·대소문자 무시.
   검색 화면과 백그라운드(주소창 검색)가 함께 씁니다. */
var WEBAPP = 'https://todayplus.github.io/design-class-2026/';
var QSEP = /[\s+*!()"“”]/;

function lexQ(src, W) {
  var T = [], i = 0, n = src.length;
  while (i < n) {
    var c = src[i];
    if (/\s/.test(c)) { i++; continue; }
    if ('+*!()'.indexOf(c) >= 0) { T.push({ t: c }); i++; continue; }
    if ('"“”'.indexOf(c) >= 0) {
      var j = i + 1;
      while (j < n && '"“”'.indexOf(src[j]) < 0) j++;
      if (j >= n) W.push('따옴표가 닫히지 않아 끝까지 한 구절로 찾습니다');
      var p = src.slice(i + 1, j).trim();
      if (p) T.push({ t: 'w', w: p });
      i = j + 1; continue;
    }
    var k = i;
    while (k < n && !QSEP.test(src[k])) k++;
    var w = src.slice(i, k);
    T.push(w === 'AND' ? { t: '*' } : w === 'OR' ? { t: '+' } : w === 'NOT' ? { t: '!' } : { t: 'w', w: w });
    i = k;
  }
  return T;
}

function parseQ(src) {
  var W = [], T = lexQ(src, W), k = 0;
  function eat(t) { if (T[k] && T[k].t === t) { k++; return true; } return false; }
  function AND(a, b) { return a && b ? { and: [a, b] } : a || b; }
  function OR(a, b) { return a && b ? { or: [a, b] } : a || b; }
  function prim() {
    var x = T[k]; if (!x) return null;
    if (x.t === 'w') { k++; var w = x.w.toLowerCase(); return { w: w, ns: w.replace(/\s+/g, ''), o: x.w }; }
    if (x.t === '(') { k++; var e = or(); if (!eat(')')) W.push("닫는 괄호 ')'가 없어 식 끝에서 닫았습니다"); return e; }
    return null;
  }
  function not() { if (eat('!')) { var e = not(); return e ? { not: e } : null; } return prim(); }
  function and() {
    var l = not();
    for (;;) { var x = T[k]; if (!x || x.t === '+' || x.t === ')') return l; eat('*'); l = AND(l, not()); }
  }
  function or() { var l = and(); while (eat('+')) l = OR(l, and()); return l; }
  var e = or();
  while (k < T.length) { k++; W.push("여는 괄호 없는 ')'는 빼고 찾습니다"); e = AND(e, or()); }
  return { e: e, W: W, ops: T.some(function (x) { return x.t !== 'w'; }) || T.length > 1 };
}

function evalQ(e, h) {
  if (e.w !== undefined) return h.indexOf(e.ns) >= 0;
  if (e.not) return !evalQ(e.not, h);
  if (e.and) return evalQ(e.and[0], h) && evalQ(e.and[1], h);
  return evalQ(e.or[0], h) || evalQ(e.or[1], h);
}

/* 사람이 읽는 해석 — 의자 AND (유아 OR 차량) AND NOT 흔들 */
function showQ(e, p) {
  p = p || 0;
  if (e.w !== undefined) return QSEP.test(e.o) || /^(AND|OR|NOT)$/.test(e.o) ? '"' + e.o + '"' : e.o;
  if (e.not) return 'NOT ' + showQ(e.not, 3);
  var op = e.and ? ' AND ' : ' OR ', lv = e.and ? 2 : 1, a = e.and || e.or;
  var t = showQ(a[0], lv) + op + showQ(a[1], lv);
  return p > lv ? '(' + t + ')' : t;
}

/* 강조할 낱말(NOT 아래 낱말은 제외) → 띄어쓰기 무시 정규식 */
function hlRegex(e) {
  var out = [];
  (function walk(x, neg) {
    if (!x) return;
    if (x.w !== undefined) { if (!neg && x.ns) out.push(x.ns); return; }
    if (x.not) return walk(x.not, !neg);
    (x.and || x.or).forEach(function (y) { walk(y, neg); });
  })(e, false);
  out = out.filter(function (w, i) { return out.indexOf(w) === i; }).sort(function (a, b) { return b.length - a.length; });
  if (!out.length) return null;
  return new RegExp('(' + out.map(function (w) {
    return Array.from(w).map(function (ch) { return ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }).join('\\s*');
  }).join('|') + ')', 'gi');
}

/* 물품 색인: 필드 사이에 \u0001 을 넣어 필드를 넘나드는 우연 일치를 막음 */
function buildIndex(DATA) {
  var IDX = [];
  DATA.forEach(function (c) {
    c.groups.forEach(function (g, gi) {
      g.items.forEach(function (it, i) {
        IDX.push({ ko: it.ko, en: it.en || '', c: c.no, g: g.no, gi: gi, i: i,
          h: [it.ko, it.en, g.range].filter(Boolean).join('\u0001').toLowerCase().replace(/\s+/g, '') });
      });
    });
  });
  return IDX;
}

function searchIdx(IDX, src) {
  var Q = parseQ(src), r = [];
  if (Q.e) for (var i = 0; i < IDX.length; i++) if (evalQ(Q.e, IDX[i].h)) r.push(IDX[i]);
  return { Q: Q, r: r };
}

/* 물품명이 검색어로 시작하는 것을 앞으로 (낱말 하나일 때) */
function rankResults(r, src) {
  var w = src.trim().toLowerCase().replace(/\s+/g, '');
  if (!w || QSEP.test(src.trim())) return r;
  function score(d) {
    var ko = d.ko.toLowerCase().replace(/\s+/g, ''), en = d.en.toLowerCase().replace(/\s+/g, '');
    if (ko === w || en === w) return 0;
    if (ko.indexOf(w) === 0 || en.indexOf(w) === 0) return 1;
    if (ko.indexOf(w) >= 0 || en.indexOf(w) >= 0) return 2;
    return 3; // 군 범위로만 맞은 것
  }
  return r.map(function (d, i) { return [score(d), i, d]; })
    .sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; })
    .map(function (x) { return x[2]; });
}

function webLink(c, g, ed) { return WEBAPP + (ed === 2026 ? '?ed=2026' : '') + (c ? '#c/' + c + (g ? '/g/' + g : '') : ''); }

/* 판(edition) — 2027판: data.js(DATA), 2026판: data26.js(DATA26) */
var EDS = {
  2027: { notice: '지식재산처 고시 제2026-23호', locarno: '제16판', from: '2027. 1. 1.', applies: '2027. 1. 1. 이후 출원분' },
  2026: { notice: '특허청(현 지식재산처) 고시 제2025-8호', locarno: '제15판', from: '2026. 1. 1.', applies: '2026. 12. 31.까지 출원분' }
};
function pad2(n) { return (n < 10 ? '0' : '') + n; }
