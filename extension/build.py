"""확장앱 빌드 — 웹앱 index.html 의 DATA 를 뽑아 data.js 로 만들고,
크롬용·웨일용 manifest 를 각각 붙여 dist/*.zip 으로 묶는다.
사용: python3 build.py   (extension 폴더에서)"""
import json, os, re, shutil, zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
SRC, DIST = os.path.join(HERE, 'src'), os.path.join(HERE, 'dist')
VERSION = '1.4.2'

# 1) 데이터 — 웹앱과 같은 원본에서
html = open(os.path.join(HERE, '..', 'index.html'), encoding='utf-8').read()
m = re.search(r'^const DATA27=(\[.*\]);?\s*$', html, re.M)
data = json.loads(m.group(1))
n = sum(len(g['items']) for c in data for g in c['groups'])
open(os.path.join(SRC, 'data.js'), 'w', encoding='utf-8').write(
    '/* 지식재산처 고시 제2026-23호 물품류별 물품목록(2027. 1. 1. 시행) — build.py 가 웹앱 index.html 에서 생성 */\n'
    'var DATA=' + json.dumps(data, ensure_ascii=False, separators=(',', ':')) + ';\n')

# 2026판(2026. 12. 31.까지 출원분) — 웹앱 data-2026.js 에서
d26 = open(os.path.join(HERE, '..', 'data-2026.js'), encoding='utf-8').read().replace('window.DATA26=', 'var DATA26=', 1)
open(os.path.join(SRC, 'data26.js'), 'w', encoding='utf-8').write(d26)

ICONS = {s: f'icons/{s}.png' for s in ('16', '32', '48', '128')}
BASE = {
    'manifest_version': 3,
    'name': '디자인 물품분류 검색 2027',
    'short_name': '물품분류 2027',
    'version': VERSION,
    'description': f'디자인 물품류별 물품목록 2027판({n:,}개)·2026판 물품의 류·군을 검색식(+ * ! 괄호)으로 바로 찾고 류·군을 복사합니다.',
    'icons': ICONS,
    'background': {'service_worker': 'bg.js'},
    'omnibox': {'keyword': 'dc'},
    'homepage_url': 'https://todayplus.github.io/design-class-2026/',
    'permissions': ['contextMenus', 'storage', 'clipboardWrite'],
}

chrome = dict(BASE)
chrome['permissions'] = BASE['permissions'] + ['sidePanel']
chrome['action'] = {'default_popup': 'search.html?mode=popup', 'default_title': '디자인 물품분류 검색 (Alt+Shift+D)',
                    'default_icon': {k: ICONS[k] for k in ('16', '32')}}
chrome['side_panel'] = {'default_path': 'search.html?mode=panel'}
chrome['commands'] = {'_execute_action': {'suggested_key': {'default': 'Alt+Shift+D'}, 'description': '검색 창 열기'}}

# 웨일(기본): 크롬처럼 주소창 옆 확장앱 목록·툴바에 표시되는 팝업형.
# 웨일은 sidebar_action 이 있으면 사이드바 확장앱으로 취급하므로 이 패키지에는 넣지 않는다.
whale = dict(BASE)
whale['action'] = dict(chrome['action'])
whale['commands'] = dict(chrome['commands'])

# 웨일 사이드바형(선택): 툴바 버튼 대신 사이드바 아이콘으로 연다.
whale_sidebar = dict(BASE)
whale_sidebar['sidebar_action'] = {'default_page': 'search.html?mode=panel', 'default_title': '디자인 물품분류 검색',
                           'default_icon': {k: ICONS[k] for k in ('16', '32')}}

os.makedirs(DIST, exist_ok=True)
FILES = ['search.html', 'search.css', 'search.js', 'query.js', 'bg.js', 'data.js', 'data26.js'] + list(ICONS.values())
for name, man in (('chrome', chrome), ('whale', whale), ('whale-sidebar', whale_sidebar)):
    d = os.path.join(DIST, name)
    shutil.rmtree(d, ignore_errors=True); os.makedirs(os.path.join(d, 'icons'))
    for f in FILES: shutil.copy(os.path.join(SRC, f), os.path.join(d, f))
    json.dump(man, open(os.path.join(d, 'manifest.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
    z = os.path.join(DIST, f'design-class-2026-{name}-v{VERSION}.zip')
    with zipfile.ZipFile(z, 'w', zipfile.ZIP_DEFLATED) as zf:
        for f in ['manifest.json'] + FILES: zf.write(os.path.join(d, f), f)
    # 홈페이지(todayplus.github.io)는 버전 번호가 없는 고정 이름 zip을 내려받게 한다 — 버전을 올려도 링크가 끊기지 않음
    shutil.copyfile(z, os.path.join(DIST, f'design-class-2026-{name}.zip'))
    print(name, z, os.path.getsize(z), 'bytes')
print('items', n)
