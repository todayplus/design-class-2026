"""물품류별 물품목록(지식재산처 고시 제2026-23호) fixed.pdf → data2027.json
구조: [{no,name,note,exam,groups:[{no,range,note,items:[{ko,en}]}]}]"""
import pdfplumber, re, json, sys, collections

PDF = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/newlist/fixed.pdf'
OUT = sys.argv[2] if len(sys.argv) > 2 else '/home/claude/newlist/data2027.json'
EXAM = {1, 2, 3, 5, 9, 11, 19}
HG = re.compile(r'[가-힣]')


def lines_of(page):
    ws = page.extract_words(x_tolerance=1.5, y_tolerance=2, keep_blank_chars=False, use_text_flow=False)
    rows = []
    for w in sorted(ws, key=lambda w: (round(w['top']), w['x0'])):
        for r in rows:
            if abs(r['top'] - w['top']) < 3 and abs(r['size'] - (w['bottom'] - w['top'])) < 4:
                r['ws'].append(w); break
        else:
            rows.append({'top': w['top'], 'size': w['bottom'] - w['top'], 'ws': [w]})
    rows.sort(key=lambda r: r['top'])
    for r in rows:
        r['ws'].sort(key=lambda w: w['x0'])
        r['text'] = ' '.join(w['text'] for w in r['ws'])
        r['x0'] = r['ws'][0]['x0']
    return rows


def segments(row, gap=10):
    segs, cur = [], None
    for w in row['ws']:
        if cur and w['x0'] - cur['x1'] <= gap:
            cur['text'] += ' ' + w['text']; cur['x1'] = w['x1']
        else:
            cur = {'x0': w['x0'], 'x1': w['x1'], 'text': w['text']}; segs.append(cur)
    return segs


def complete(s):
    i = s.find('(')
    return i >= 0 and s.count('(') <= s.count(')') and s.rstrip().endswith(')')   # ')'가 하나 더 있는 원문 오타도 완결로 봄


def split_item(s):
    """'한글명(English)' → (ko, en). 한글명 안의 [..] 나 (한글..) 는 이름에 남김."""
    s = re.sub(r'\s+', ' ', s).strip()
    while s.endswith('))') and s.count(')') > s.count('('): s = s[:-1]          # 원문 괄호 하나 더(오타)
    for m in re.finditer(r'\(', s):
        i = m.start(); nxt = s[i + 1:i + 2]
        if nxt and not HG.match(nxt):
            # 이 괄호가 끝까지 짝이 맞는지
            depth = 0
            for j in range(i, len(s)):
                depth += {'(': 1, ')': -1}.get(s[j], 0)
                if depth == 0: break
            if j == len(s) - 1:
                return s[:i].strip(), s[i + 1:-1].strip()
    return s, ''


def is_cont(sx):
    """다른 항목의 영문 이어짐 줄인가: ')'가 '('보다 먼저 나오거나, 괄호 없이 소문자로 시작"""
    o, c = sx.find('('), sx.find(')')
    if c >= 0 and (o < 0 or c < o): return True
    return o < 0 and c < 0 and bool(re.match(r'^[a-z\[/,&-]', sx))


KJOIN = []                 # 한글-한글 줄바꿈 기록 (띄어쓰기 판단용)
NOSPACE = {('제', '외'), ('인터페이', '스'), ('분', '무기'), ('케이', '프'), ('외', '투'), ('사각모', '자')}   # 낱말 중간 줄바꿈(붙여 씀) — PDF 대조로 확인


def join(a, b):
    if not a: return b
    if HG.search(a[-1:]) and HG.match(b[:1]):
        KJOIN.append((a, b))
        if (re.search(r'[가-힣]+$', a).group(), re.match(r'[가-힣]+', b).group()) in NOSPACE: return a + b
        return a + ' ' + b
    if a.endswith('-') and not a.endswith(' -'): return a + b
    return a + ' ' + b


def main():
    pdf = pdfplumber.open(PDF)
    classes, C, G = {}, None, None
    state = None            # 'range' | 'note' | 'items' | 'cnote'
    cols = []               # 현재 블록의 열별 진행 중 항목
    warns = []

    carry = ''              # 쪽 끝에서 끊긴 항목(다음 쪽 첫머리에 이어짐)

    def finalize(sx):
        ko, en = split_item(sx)
        if not en: warns.append(('영문없음', C['no'], G['no'], sx))
        G['items'].append({'ko': ko, 'en': en})

    def flush(final=True):
        """열 1 → 열 2 → 열 3 순서로 읽으며 줄바꿈·열바꿈·쪽바꿈으로 끊긴 항목을 잇는다."""
        nonlocal cols, carry
        if G is not None:
            cur = carry; carry = ''
            for col in cols:
                for sx in col['segs']:
                    head = re.match(r'^[^()]*[가-힣\]]\s*\(', sx)
                    if cur and not complete(cur) and head and cur.startswith(head.group()):
                        cur = sx; continue                                                   # 원문에 같은 줄이 겹쳐 인쇄된 경우
                    if cur and complete(cur) and is_cont(sx) and sx.rstrip().endswith(']') and cur.endswith(')'):
                        cur = cur[:-1].rstrip() + ' ' + sx.strip() + ')'; continue          # '…[a b) c]' 괄호 순서 오타
                    if cur and (not complete(cur) or is_cont(sx)):
                        if complete(cur): warns.append(('완결 뒤 이어짐', C['no'], G['no'], cur, sx))
                        cur = join(cur, sx)
                    else:
                        if cur: finalize(cur)
                        cur = sx
            if cur:
                if not final and not complete(cur): carry = cur
                else: finalize(cur)
        elif carry:
            carry = ''
        cols = []

    def col_of(x):
        for k, c in enumerate(cols):
            if abs(c['x'] - x) < 18: return k
        cols.append({'x': x, 'segs': []})
        cols.sort(key=lambda c: c['x'])
        return col_of(x)

    started = False
    for pi, page0 in enumerate(pdf.pages):
        # 오른쪽 류 탭(작은 글자) 제거
        page = page0.filter(lambda o: not (o.get('object_type') == 'char' and o['x0'] >= 510 and o.get('size', 99) < 9.5))
        chars = page.chars
        if not chars: continue
        bigd = ''.join(c['text'] for c in sorted(chars, key=lambda c: c['x0']) if c['size'] >= 40 and c['text'].isdigit())
        rows = lines_of(page)
        txt = '\n'.join(r['text'] for r in rows)
        if bigd:
            # 류 표제 쪽: 큰 숫자, 류 이름, ★주
            flush(); G = None; started = True
            no = int(bigd)
            C = classes.setdefault(no, {'no': no, 'name': '', 'note': '', 'exam': no in EXAM, 'groups': []})
            state = 'intro'
            ws = page.extract_words(x_tolerance=1.5, y_tolerance=2)
            star = next((w for w in ws if w['text'].startswith('★주')), None)
            hdr = next((w for w in ws if w['text'] == '군'), None)
            if star:
                top0 = star['top'] - 2; xmin = star['x0'] - 2
                xmax = hdr['x0'] - 3 if hdr and hdr['x0'] > star['x0'] + 30 and hdr['top'] < star['top'] + 60 else 1e9
                ymax = hdr['top'] - 2 if hdr and xmax == 1e9 else 1e9
                nw = [w for w in ws if w['top'] >= top0 and w['x0'] >= xmin and w['x1'] <= xmax and w['top'] < ymax]
                nrows = collections.OrderedDict()
                for w in sorted(nw, key=lambda w: (round(w['top'] / 3), w['x0'])):
                    nrows.setdefault(round(w['top'] / 3), []).append(w['text'])
                note = ''
                for k, v in nrows.items():
                    line = ' '.join(v)
                    note = (note + ' ' + line) if re.match(r'^[가-하]\.', line) or not note else join(note, line)
                note = re.sub(r'★주\s*:\s*', '', note).strip()
                m2 = re.match(r'^(.*?)\s+(가\.)\s+(.*)$', note)            # '★주 : 가.' 표식이 첫 줄보다 아래 놓인 경우
                if m2 and not note.startswith('가.') and len(m2.group(1)) < 60: note = '가. ' + m2.group(1) + ' ' + m2.group(3)
                C['note'] = note
            continue
        hd = re.match(r'^제\s*(\d+)\s*류\s*(.*)$', rows[0]['text'].strip()) if rows[0]['top'] < 90 else None
        if not started: continue
        if not hd:
            if re.search(r'부\s*록', txt): flush(); break
            continue
        no = int(hd.group(1))
        if classes.get(no) is not C: flush(); G = None; C = classes.setdefault(no, {'no': no, 'name': '', 'note': '', 'exam': no in EXAM, 'groups': []})
        if not C['name']: C['name'] = hd.group(2).strip()
        rows = rows[1:]
        # 범위가 두 줄일 때 첫 줄이 'NN군 물품의 범위' 행보다 위에 놓이는 경우 → 범위 앞에 붙임
        fixed = []
        for r in rows:
            m = re.match(r'^(\d\d)군\s+물품의\s*범위\s*(.*)$', r['text'].strip())
            if m and fixed and fixed[-1]['x0'] > 150 and 0 < r['top'] - fixed[-1]['top'] < 16:
                prev = fixed.pop()
                r = dict(r); r['text'] = m.group(1) + '군 물품의 범위 ' + prev['text'] + ' ' + m.group(2)
            fixed.append(r)
        rows = fixed
        for r in rows:
            t = r['text'].strip()
            if re.fullmatch(r'-\s*\d+\s*-', t): continue                       # 쪽번호
            m = re.match(r'^(\d\d)군\s+물품의\s*범위\s*(.*)$', t)
            if m:
                flush()
                gno = m.group(1)
                G = next((g for g in C['groups'] if g['no'] == gno), None)
                if G is None:
                    G = {'no': gno, 'range': m.group(2).strip(), 'note': '', 'items': []}; C['groups'].append(G)
                state = 'range'; continue
            if G is None: continue
            if t.startswith('물품의 명칭'):
                state = 'items'; continue
            if state in ('range', 'note') and re.match(r'^주\s*:', t):
                G['note'] = re.sub(r'^주\s*:\s*', '', t); state = 'note'; continue
            if state == 'range' and r['x0'] < 150 and re.search(r'[가-힣\]]\s*\([A-Za-z0-9]', t) and not re.match(r'^(주\s*:|[가-하]\.)', t):
                state = 'items'                 # '물품의 명칭' 머리 없이 바로 항목이 오는 경우
            if state == 'range':
                G['range'] = join(G['range'], t); continue
            if state == 'note':
                G['note'] = G['note'] + ' ' + t; continue
            if state == 'items':
                for sg in segments(r):
                    cols[col_of(sg['x0'])]['segs'].append(sg['text'])
        if state == 'items': flush(final=False)
    flush()
    data = [classes[k] for k in sorted(classes)]
    def tidy(x):
        x = re.sub(r'\s+', ' ', x).strip()
        return re.sub(r'\s*[•․ㆍ]\s*', '·', x)          # 가운뎃점 통일
    for c in data:
        if all(len(t) == 1 for t in c['name'].split()): c['name'] = c['name'].replace(' ', '')   # '식 품' → '식품'
        c['name'] = tidy(c['name'])
        c['note'] = tidy(c['note'])
        for g in c['groups']:
            g['range'] = tidy(g['range']); g['note'] = tidy(g['note'])
            for it in g['items']: it['ko'] = tidy(it['ko']); it['en'] = re.sub(r'\s+', ' ', it['en']).strip()
        for g in c['groups']:
            g['range'] = re.sub(r'\s+', ' ', g['range']).strip(); g['note'] = re.sub(r'\s+', ' ', g['note']).strip()
    json.dump(data, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
    json.dump(KJOIN, open(OUT + '.kjoin.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
    n = sum(len(g['items']) for c in data for g in c['groups'])
    print('classes', len(data), 'groups', sum(len(c['groups']) for c in data), 'items', n)
    print('warnings', len(warns))
    for w in warns[:40]: print('  ', w)


main()
