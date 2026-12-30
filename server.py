import json, os, re, sqlite3, shutil, threading, webbrowser, datetime, glob, time
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from urllib.parse import urlparse, parse_qs, unquote

import sys
if sys.stdout is None: sys.stdout = sys.stderr = open(os.devnull, 'w')  # runs without a black window
def taskbar_icon():
    # Windows shows Edge's logo for app windows, so give our window its own identity and icon
    try:
        import ctypes as C, time, uuid
        from ctypes import wintypes as W
        u, sh, ole = C.WinDLL('user32'), C.WinDLL('shell32'), C.WinDLL('ole32')
        home = os.environ.get('BBF_HOME') or os.path.dirname(os.path.abspath(__file__))
        ico = os.path.join(home, 'icon.ico')
        try:  # an update only brings public/, so refresh the installed icon from it
            import shutil
            shutil.copyfile(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'public', 'favicon.ico'), ico)
        except OSError as e: print('Icon update:', e)
        title = 'BBF Supply Chain Management'
        ENUM = C.WINFUNCTYPE(W.BOOL, W.HWND, W.LPARAM)
        u.EnumWindows.argtypes = [ENUM, W.LPARAM]
        u.GetWindowTextW.argtypes = [W.HWND, W.LPWSTR, C.c_int]
        u.LoadImageW.argtypes = [W.HINSTANCE, W.LPCWSTR, W.UINT, C.c_int, C.c_int, W.UINT]; u.LoadImageW.restype = W.HANDLE
        u.SendMessageW.argtypes = [W.HWND, W.UINT, W.WPARAM, W.LPARAM]
        sh.SHGetPropertyStoreForWindow.argtypes = [W.HWND, C.c_void_p, C.c_void_p]
        class KEY(C.Structure): _fields_ = [('fmt', C.c_byte * 16), ('pid', W.DWORD)]
        class VAR(C.Structure): _fields_ = [('vt', W.WORD), ('r', W.WORD * 3), ('p', C.c_wchar_p), ('x', C.c_void_p)]
        guid = lambda g: (C.c_byte * 16).from_buffer_copy(uuid.UUID(g).bytes_le)
        fmt, iid = guid('9f4c2855-9f79-4b39-a8d0-e1d42de1d5f3'), guid('886d8eeb-8cf2-4446-8d02-cdba1dbdcf99')
        big = u.LoadImageW(None, ico, 1, 48, 48, 0x10); small = u.LoadImageW(None, ico, 1, 16, 16, 0x10)
        ole.CoInitialize(None)
        found, done = [], set()
        def check(h, _):
            t = C.create_unicode_buffer(200); u.GetWindowTextW(h, t, 200)
            if t.value == title: found.append(h)
            return True
        cb = ENUM(check)
        for _ in range(60):
            found.clear(); u.EnumWindows(cb, 0)
            for h in found:
                store = C.c_void_p()
                if sh.SHGetPropertyStoreForWindow(h, C.byref(iid), C.byref(store)) == 0:
                    vt = C.cast(store, C.POINTER(C.POINTER(C.c_void_p)))[0]
                    put = C.WINFUNCTYPE(C.c_long, C.c_void_p, C.POINTER(KEY), C.POINTER(VAR))(vt[6])
                    run = f'"{os.path.join(home, "py", "BagdadFactory.exe")}" "{os.path.join(home, "launcher.py")}"'
                    for pid, val in ((2, run), (4, 'BBF Supply Chain Management'), (3, ico + ',0'), (5, 'BagdadBreadFactory.Factory')):
                        put(store, C.byref(KEY(fmt, pid)), C.byref(VAR(31, (0, 0, 0), val)))
                    C.WINFUNCTYPE(C.c_ulong, C.c_void_p)(vt[2])(store)
                u.SendMessageW(h, 0x80, 1, big); u.SendMessageW(h, 0x80, 0, small); done.add(h)
            if done and _ > 10: break
            time.sleep(0.5)
    except Exception as e: print('Taskbar icon:', e)
def installed_app():
    # shortcut Edge makes on "Install this site as an app": only that window can hold the menu in its title bar
    for root in (os.path.join(os.environ.get('APPDATA', ''), r'Microsoft\Windows\Start Menu\Programs'),
                 os.path.join(os.path.expanduser('~'), 'Desktop')):
        for f in glob.glob(os.path.join(glob.escape(root), '**', 'Bagdad Bread Factory*.lnk'), recursive=True):
            try:
                with open(f, 'rb') as h:
                    if '--app-id='.encode('utf-16-le') in h.read(): return f
            except OSError: pass
def show(url):
    if os.name == 'nt': threading.Thread(target=taskbar_icon).start()
    try:
        app = installed_app()
        if app: os.startfile(app)
        else: os.startfile('msedge', arguments=f'--app={url}')  # own window, like software
    except Exception: webbrowser.open(url)
HERE = os.path.dirname(os.path.abspath(__file__))
cfg = {'PASSWORD': '', 'SECOND_BACKUP': '', 'NETWORK': 'no'}
for line in open(os.path.join(os.environ.get('BBF_HOME', HERE), 'config.txt'), encoding='utf-8-sig'):
    if '=' in line and not line.startswith('#'):
        k, v = line.split('=', 1); cfg[k.strip()] = v.strip()

# Data lives outside the program folder, so updating the software never removes it
DATA = os.environ.get('BBF_DATA') or os.path.join(os.path.expanduser('~'), 'BagdadFactoryData')
BACK = os.path.join(DATA, 'backups'); os.makedirs(BACK, exist_ok=True)
DB = os.path.join(DATA, 'factory.db'); LATEST = os.path.join(BACK, 'latest.db')
lock = threading.Lock()

def healthy(path):
    try:
        c = sqlite3.connect(path)
        try: return c.execute('PRAGMA quick_check').fetchone()[0] == 'ok'
        finally: c.close()
    except sqlite3.Error: return False

def connect():
    c = sqlite3.connect(DB); c.row_factory = sqlite3.Row
    c.execute('PRAGMA synchronous=FULL')
    return c

def copy_to(dest):
    src, out = sqlite3.connect(DB), sqlite3.connect(dest)
    try: src.backup(out)
    finally: out.close(); src.close()

def daily():  # state before the first change of each day, last 90 kept
    f = os.path.join(BACK, f'day-{datetime.date.today()}.db')
    if not os.path.exists(f): copy_to(f)
    for old in sorted(glob.glob(os.path.join(BACK, 'day-*.db')))[:-90]: os.remove(old)

def latest():
    copy_to(LATEST)
    if cfg['SECOND_BACKUP']:
        try:
            os.makedirs(cfg['SECOND_BACKUP'], exist_ok=True)
            shutil.copy2(LATEST, os.path.join(cfg['SECOND_BACKUP'], f'factory-{datetime.date.today()}.db'))
        except OSError as e: print('WARNING: second backup failed:', e)

# Repair from backup if the database is missing or damaged
if (not os.path.exists(DB) or not healthy(DB)) and os.path.exists(LATEST) and healthy(LATEST):
    if os.path.exists(DB): os.replace(DB, DB + f'.damaged-{datetime.datetime.now():%Y%m%d%H%M%S}')
    shutil.copy2(LATEST, DB); print('Database restored from backup.')
c = connect()
c.executescript('''CREATE TABLE IF NOT EXISTS orders(date TEXT, branch INTEGER, code INTEGER, qty REAL, updated TEXT, PRIMARY KEY(date,branch,code));
CREATE TABLE IF NOT EXISTS products(code INTEGER PRIMARY KEY, bn TEXT, en TEXT, unit TEXT, deleted INTEGER);''')
if 'price' not in [r['name'] for r in c.execute('PRAGMA table_info(products)')]:
    c.execute('ALTER TABLE products ADD COLUMN price REAL')
if 'cat' not in [r['name'] for r in c.execute('PRAGMA table_info(products)')]:
    c.execute('ALTER TABLE products ADD COLUMN cat INTEGER')
# Every showroom order is its own receipt, numbered 1, 2, 3... for each order date.
# The orders table stays as the day's total per showroom, which the other pages read.
c.executescript('''CREATE TABLE IF NOT EXISTS slips(date TEXT, no INTEGER, branch INTEGER, code INTEGER, qty REAL, updated TEXT, PRIMARY KEY(date,no,code));
CREATE TABLE IF NOT EXISTS slipno(date TEXT PRIMARY KEY, last INTEGER);''')
def next_no(c, date):
    r = c.execute('SELECT last FROM slipno WHERE date=?', (date,)).fetchone()
    return (r[0] if r else 0) + 1
with c:  # orders saved before receipt numbers existed get one each
    for date, branch in [tuple(r) for r in c.execute('SELECT date,branch FROM orders WHERE NOT EXISTS(SELECT 1 FROM slips s WHERE s.date=orders.date AND s.branch=orders.branch) GROUP BY date,branch ORDER BY date,MIN(updated)')]:
        no = next_no(c, date)
        c.execute('INSERT INTO slips SELECT date,?,branch,code,qty,updated FROM orders WHERE date=? AND branch=?', (no, date, branch))
        c.execute('INSERT OR REPLACE INTO slipno VALUES(?,?)', (date, no))
# The number printed on a receipt counts each showroom separately: 1, 2, 3... per date.
# "no" stays the internal id. Rows here are kept, so a number is never reused or changed.
c.execute('CREATE TABLE IF NOT EXISTS slipbn(date TEXT, no INTEGER, branch INTEGER, bno INTEGER, PRIMARY KEY(date,no))')
def next_bno(c, date, branch):
    return c.execute('SELECT IFNULL(MAX(bno),0)+1 FROM slipbn WHERE date=? AND branch=?', (date, branch)).fetchone()[0]
with c:  # receipts saved before this get their showroom number now
    for date, no, branch in [tuple(r) for r in c.execute('SELECT DISTINCT date,no,branch FROM slips s WHERE NOT EXISTS(SELECT 1 FROM slipbn b WHERE b.date=s.date AND b.no=s.no) ORDER BY date,no')]:
        c.execute('INSERT INTO slipbn VALUES(?,?,?,?)', (date, no, branch, next_bno(c, date, branch)))
# What a product was called and cost on a date, kept from before it was changed or deleted
c.execute('CREATE TABLE IF NOT EXISTS dayprod(date TEXT, code INTEGER, bn TEXT, en TEXT, unit TEXT, price REAL, cat INTEGER, PRIMARY KEY(date,code))')
# Changes saved from the showroom receipt page, shown to the admin on the dashboard
c.execute('CREATE TABLE IF NOT EXISTS memoedit(date TEXT, no INTEGER, branch INTEGER, updated TEXT, detail TEXT)')
c.close()
# Branch (showroom) list. id is the number saved with orders and receipts; a removed branch is only marked off
BRANCH_NAMES = ['বাগদাদ ব্রেড ফ্যাক্টরি', 'অক্সিজেন', 'নয়ারহাট', 'গুলবাগ', 'ফিয়েস্তা', 'জামশেদ শাহ রোড']
def branch_table():  # also run after a restore, as an older copy has no such table
    c = connect()
    with c:
        c.execute('CREATE TABLE IF NOT EXISTS branches(id INTEGER PRIMARY KEY, name TEXT, off INTEGER)')
        if not c.execute('SELECT 1 FROM branches').fetchone():
            c.executemany('INSERT INTO branches VALUES(?,?,0)', enumerate(BRANCH_NAMES, 1))
    c.close()
branch_table(); latest()

# ---- Google Drive sync: this computer's database is copied to the signed-in Google account ----
import base64, hashlib, secrets, socket
from urllib.request import Request, urlopen
from urllib.parse import urlencode
from urllib.error import HTTPError
GFILE = os.path.join(DATA, 'google.json')  # sign-in is remembered here, on this computer only
gwake, glock, gpending, gnote = threading.Event(), threading.Lock(), {}, {'error': ''}
GNAME = f'BBF-factory-{socket.gethostname()}.db'  # one file per computer, so none overwrites another

def gload():
    try:
        with open(GFILE) as f: return json.load(f)
    except (OSError, ValueError): return {}
def gsave(s):
    with open(GFILE + '.tmp', 'w') as f: json.dump(s, f)
    os.replace(GFILE + '.tmp', GFILE)
def gtoken(**extra):
    data = {'client_id': cfg.get('GOOGLE_ID', ''), 'client_secret': cfg.get('GOOGLE_SECRET', ''), **extra}
    with urlopen(Request('https://oauth2.googleapis.com/token', urlencode(data).encode()), timeout=30) as r: return json.load(r)
def gapi(token, url, data=None, method=None, kind='application/json'):
    head = {'Authorization': 'Bearer ' + token}
    if data is not None: head['Content-Type'] = kind
    with urlopen(Request('https://www.googleapis.com/' + url, data, head, method=method), timeout=60) as r: return r.read()
def gfiles(token, q):
    p = urlencode({'q': q + ' and trashed=false', 'orderBy': 'modifiedTime desc', 'fields': 'files(id,name,size,modifiedTime)'})
    return json.loads(gapi(token, 'drive/v3/files?' + p))['files']
def has_data(path):
    c = sqlite3.connect(path)
    try:
        if c.execute('SELECT EXISTS(SELECT 1 FROM orders) OR EXISTS(SELECT 1 FROM products)').fetchone()[0]: return True
        # an edited branch list counts too; an older copy has no branch table
        if not c.execute("SELECT 1 FROM sqlite_master WHERE name='branches'").fetchone(): return False
        return c.execute('SELECT id,name,off FROM branches ORDER BY id').fetchall() != [(i, n, 0) for i, n in enumerate(BRANCH_NAMES, 1)]
    finally: c.close()

def gsync():
    with glock:
        s = gload()
        if not s.get('refresh'): return
        try:
            with lock:
                if not has_data(LATEST): return  # an empty new computer uploads nothing
                with open(LATEST, 'rb') as f: body = f.read()
            digest = hashlib.sha256(body).hexdigest()
            if digest != s.get('digest'):
                token = gtoken(refresh_token=s['refresh'], grant_type='refresh_token')['access_token']
                found = gfiles(token, f"name='{GNAME}'")
                fid = found[0]['id'] if found else json.loads(gapi(token, 'drive/v3/files', json.dumps({'name': GNAME}).encode()))['id']
                gapi(token, f'upload/drive/v3/files/{fid}?uploadType=media', body, 'PATCH', 'application/octet-stream')
                s.update(digest=digest, synced=f'{datetime.datetime.now():%d/%m/%Y %I:%M %p}'); gsave(s)
            gnote['error'] = ''
        except HTTPError as e:
            gnote['error'] = 'Google refused the request. Sign out and sign in again.' if e.code in (400, 401, 403) else f'Google error {e.code}. Will try again.'
        except (OSError, ValueError, KeyError, sqlite3.Error): gnote['error'] = 'Waiting for internet. Will try again.'

def gloop():
    while True:
        gsync(); gwake.wait(60); gwake.clear()

def glogin(port):
    state, verifier = secrets.token_urlsafe(24), secrets.token_urlsafe(64)
    redirect = f'http://127.0.0.1:{port}/google/callback'
    gpending.clear(); gpending.update(state=state, verifier=verifier, redirect=redirect)
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip('=')
    webbrowser.open('https://accounts.google.com/o/oauth2/v2/auth?' + urlencode({'client_id': cfg['GOOGLE_ID'], 'redirect_uri': redirect,
        'response_type': 'code', 'scope': 'https://www.googleapis.com/auth/drive.file', 'access_type': 'offline', 'prompt': 'consent',
        'state': state, 'code_challenge': challenge, 'code_challenge_method': 'S256'}))

def gcallback(query):
    q = parse_qs(query); one = lambda k: q.get(k, [''])[0]
    if not gpending or one('state') != gpending['state'] or not one('code'): return 'Sign-in was not completed. Try again from the software.'
    try:
        t = gtoken(code=one('code'), code_verifier=gpending['verifier'], redirect_uri=gpending['redirect'], grant_type='authorization_code')
        gsave({'refresh': t['refresh_token']}); gpending.clear(); gwake.set()
        return 'Signed in. You can close this page and go back to the software.'
    except (OSError, ValueError, KeyError): return 'Sign-in failed. Check GOOGLE_ID and GOOGLE_SECRET in config.txt.'

def grestore():
    s = gload()
    token = gtoken(refresh_token=s['refresh'], grant_type='refresh_token')['access_token']
    found = [f for f in gfiles(token, "name contains 'BBF-factory-'") if int(f.get('size', 0))]
    if not found: return 'No copy was found in Google Drive.'
    temp = os.path.join(BACK, 'from-google.db')
    with open(temp, 'wb') as f: f.write(gapi(token, f"drive/v3/files/{found[0]['id']}?alt=media"))
    if not healthy(temp) or not has_data(temp): return 'The Google copy is damaged or empty. Nothing was changed.'
    with lock:
        copy_to(os.path.join(BACK, f'before-restore-{datetime.datetime.now():%Y%m%d-%H%M%S}.db'))
        src, out = sqlite3.connect(temp), sqlite3.connect(DB)
        try: src.backup(out)
        finally: out.close(); src.close()
        branch_table()
        latest()
    return f"Restored {found[0]['name']}. Close the software and open it again."

class App(SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=os.path.join(HERE, 'public'), **k)
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript', '.css': 'text/css'}
    def log_message(self, *a): pass
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store'); super().end_headers()
    def reply(self, data, status=200):
        body = json.dumps(data).encode()
        self.send_response(status); self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(body))); self.end_headers(); self.wfile.write(body)
    def here(self):  # Google settings work only on the main computer itself
        return self.client_address[0] == '127.0.0.1' and self.headers.get('Host', '').split(':')[0] in ('127.0.0.1', 'localhost')
    def do_GET(self):
        u = urlparse(self.path)
        if u.path == '/google/callback' and self.here():
            body = gcallback(u.query).encode()
            self.send_response(200); self.send_header('Content-Type', 'text/plain; charset=utf-8')
            self.send_header('Content-Length', str(len(body))); self.end_headers(); return self.wfile.write(body)
        if u.path == '/api/google':
            if not self.here(): return self.reply({}, 403)
            s = gload()
            return self.reply({'setup': bool(cfg.get('GOOGLE_ID') and cfg.get('GOOGLE_SECRET')), 'signed': bool(s.get('refresh')), 'synced': s.get('synced', ''), 'error': gnote['error']})
        if u.path != '/api/data': return super().do_GET()
        d = parse_qs(u.query).get('date', [''])[0]
        c = connect()
        rows = lambda q, a=(): [dict(r) for r in c.execute(q, a)]
        out = {'orders': rows("SELECT * FROM orders WHERE date BETWEEN date(?,'-6 day') AND ?", (d, d)), 'products': rows('SELECT * FROM products'),
               'slips': rows('SELECT s.*,b.bno FROM slips s LEFT JOIN slipbn b ON b.date=s.date AND b.no=s.no WHERE s.date=? ORDER BY s.rowid', (d,)),
               'branches': rows('SELECT * FROM branches ORDER BY id')}
        out['next'] = {b['id']: next_bno(c, d, b['id']) for b in out['branches']}
        out['edits'] = rows('SELECT e.*,b.bno FROM memoedit e LEFT JOIN slipbn b ON b.date=e.date AND b.no=e.no WHERE e.date=? ORDER BY e.rowid DESC', (d,))
        out['day'] = rows("SELECT * FROM dayprod WHERE date BETWEEN date(?,'-6 day') AND ?", (d, d))
        c.close(); self.reply(out)
    def do_POST(self):
        origin = self.headers.get('Origin')
        if origin and urlparse(origin).netloc != self.headers.get('Host'): return self.reply({}, 403)
        allowed = bool(cfg['PASSWORD']) and unquote(self.headers.get('x-pass', '')) == cfg['PASSWORD']
        if self.path == '/api/quit' and self.client_address[0] == '127.0.0.1':  # restart after an update
            self.reply({}); return threading.Thread(target=self.server.shutdown).start()
        if self.path.startswith('/api/google/'):
            if not self.here(): return self.reply({}, 403)
            action = self.path.rsplit('/', 1)[1]
            if action == 'login' and cfg.get('GOOGLE_ID'): glogin(self.server.server_port)
            elif action == 'sync': gsync()
            elif action in ('logout', 'restore'):
                if action == 'logout':
                    with glock:
                        if os.path.exists(GFILE): os.remove(GFILE)
                else:
                    try:
                        with glock: return self.reply({'message': grestore()})
                    except (OSError, ValueError, KeyError, sqlite3.Error): return self.reply({'message': 'Restore failed. Check the internet and sign in.'})
            else: return self.reply({}, 404)
            return self.reply({})
        saved = bno = 0
        try:
            b = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
            with lock:
                c = connect()
                try:
                    if self.path == '/api/product':
                        if int(b['code']) <= 0 or not b['en']: raise ValueError
                        daily()
                        with c:  # days that already have orders keep the old name and price
                            for p in b.get('keep', []):
                                c.execute('INSERT OR IGNORE INTO dayprod SELECT date,?,?,?,?,?,? FROM orders WHERE code=? GROUP BY date', (p['code'], p.get('bn'), p.get('en'), p.get('unit'), p.get('price'), p.get('cat'), p['code']))
                        with c: c.execute('INSERT OR REPLACE INTO products(code,bn,en,unit,deleted,price,cat) VALUES(?,?,?,?,?,?,?)', (int(b['code']), b.get('bn', ''), b['en'], b['unit'], 1 if b.get('deleted') else 0, None if b.get('price') in (None, '') else float(b['price']), b.get('cat')))
                    elif self.path == '/api/order':
                        date, branch = b['date'], int(b['branch'])
                        if not re.fullmatch(r'\d{4}-\d\d-\d\d', date) or not c.execute('SELECT 1 FROM branches WHERE id=?', (branch,)).fetchone(): raise ValueError
                        rows = [(date, branch, int(k), float(v), datetime.datetime.now().astimezone().isoformat()) for k, v in b['items'].items() if 0 < float(v) < 100000]
                        no = int(b.get('no') or 0)  # 0 means a new receipt
                        if no:
                            if not c.execute('SELECT 1 FROM slips WHERE date=? AND no=? AND branch=?', (date, no, branch)).fetchone(): raise ValueError
                            if b.get('memo') and not rows: raise ValueError  # this page can change a receipt, not empty it
                        elif not rows or c.execute('SELECT off FROM branches WHERE id=?', (branch,)).fetchone()[0]: raise ValueError
                        daily()
                        with c:
                            if no and b.get('memo'):  # keep what was changed, old and new quantity
                                old = {r['code']: r['qty'] for r in c.execute('SELECT code,qty FROM slips WHERE date=? AND no=?', (date, no))}
                                new = {r[2]: r[3] for r in rows}
                                diff = [[k, old.get(k, 0), new.get(k, 0)] for k in {**old, **new} if old.get(k, 0) != new.get(k, 0)]
                                if diff: c.execute('INSERT INTO memoedit VALUES(?,?,?,?,?)', (date, no, branch, datetime.datetime.now().astimezone().isoformat(), json.dumps(diff)))
                            if no: c.execute('DELETE FROM slips WHERE date=? AND no=?', (date, no))
                            else:
                                no = next_no(c, date)
                                c.execute('INSERT OR REPLACE INTO slipno VALUES(?,?)', (date, no))
                                c.execute('INSERT OR REPLACE INTO slipbn VALUES(?,?,?,?)', (date, no, branch, next_bno(c, date, branch)))
                            bno = c.execute('SELECT bno FROM slipbn WHERE date=? AND no=?', (date, no)).fetchone()[0]
                            c.executemany('INSERT INTO slips VALUES(?,?,?,?,?,?)', [(d, no, br, k, v, t) for d, br, k, v, t in rows])
                            c.execute('DELETE FROM orders WHERE date=? AND branch=?', (date, branch))
                            c.execute('INSERT INTO orders SELECT date,branch,code,ROUND(SUM(qty),3),MAX(updated) FROM slips WHERE date=? AND branch=? GROUP BY date,branch,code', (date, branch))
                        saved = no
                    elif self.path == '/api/branch':
                        bid, name, off = int(b.get('id') or 0), ' '.join(str(b['name']).split()), 1 if b.get('off') else 0  # id 0 means a new branch
                        others = c.execute('SELECT name,off FROM branches WHERE id<>?', (bid,)).fetchall()
                        if not 0 < len(name) <= 40 or any(r['name'] == name for r in others): raise ValueError
                        if off and all(r['off'] for r in others): raise ValueError  # one branch must remain
                        if bid and not c.execute('SELECT 1 FROM branches WHERE id=?', (bid,)).fetchone(): raise ValueError
                        daily()
                        with c:
                            if bid: c.execute('UPDATE branches SET name=?, off=? WHERE id=?', (name, off, bid))
                            else: c.execute('INSERT INTO branches SELECT IFNULL(MAX(id),0)+1,?,? FROM branches', (name, off))
                    elif self.path == '/api/reset':
                        if not allowed: return self.reply({}, 401)
                        copy_to(os.path.join(BACK, f'before-reset-{datetime.datetime.now():%Y%m%d-%H%M%S}.db'))
                        with c:
                            c.execute('DELETE FROM orders')
                            c.execute('DELETE FROM slips')
                            c.execute('DELETE FROM slipno')
                            c.execute('DELETE FROM slipbn')
                            c.execute('DELETE FROM memoedit')
                            c.execute('DELETE FROM products')
                            c.execute('DELETE FROM dayprod')
                    else: return self.reply({}, 404)
                finally: c.close()
                latest()
        except (ValueError, KeyError, TypeError): return self.reply({}, 400)
        self.reply({'ok': True, 'no': saved, 'bno': bno})

PORT = int(os.environ.get('BBF_PORT', 8765))
host = '0.0.0.0' if cfg['NETWORK'].lower() == 'yes' else '127.0.0.1'
URL, TITLE = f'http://localhost:{PORT}', 'BBF Supply Chain Management'
webview = None  # own window (new installer); older installs keep using the Edge app window
if os.name == 'nt' and not os.environ.get('BBF_PORT'):
    try: import webview
    except Exception as e: print('No own window:', e)

def next_photo():  # a different opening photo every time
    p = os.path.join(DATA, 'splash.txt')
    try:
        with open(p) as f: n = int(f.read()) % 4 + 1
    except (OSError, ValueError): n = 1
    try:
        with open(p, 'w') as f: f.write(str(n))
    except OSError: pass
    return n

def rounded(w):  # round the corners of the opening screen
    try:
        import ctypes
        g, u = ctypes.WinDLL('gdi32'), ctypes.WinDLL('user32')
        g.CreateRoundRectRgn.restype = ctypes.c_void_p
        u.SetWindowRgn.argtypes = [ctypes.c_void_p, ctypes.c_void_p, ctypes.c_int]
        f = w.native
        u.SetWindowRgn(f.Handle.ToInt32(), g.CreateRoundRectRgn(0, 0, f.Width + 1, f.Height + 1, 32, 32), True)
    except Exception as e: print('Rounded corners:', e)

def window():
    threading.Thread(target=taskbar_icon).start()
    # the opening screen floats on the desktop while the main window loads out of sight
    splash = webview.create_window('BBF Starting', f'{URL}/splash.html?n={next_photo()}', width=750, height=500,
                                   frameless=True, easy_drag=False, resizable=False, on_top=True)
    # never create the first window hidden: it can then stay invisible for good
    splash.events.shown += lambda: on_ui(splash, centre)
    # no Windows title bar: the menu bar inside the page is the only header
    win = webview.create_window(TITLE, URL, width=1366, height=768, text_select=True, frameless=True, easy_drag=False, hidden=True)
    big = [False]
    def toggle():
        if big[0]: win.restore()
        else:
            try:  # without this a frameless window covers the taskbar when maximized
                from System import Func, Type
                from System.Drawing import Rectangle
                from System.Windows.Forms import Screen
                f = win.native
                def fit():
                    s = Screen.FromControl(f); a, m = s.WorkingArea, s.Bounds
                    f.MaximizedBounds = Rectangle(a.X - m.X, a.Y - m.Y, a.Width, a.Height)
                f.Invoke(Func[Type](fit))
            except Exception as e: print('Maximize area:', e)
            win.maximize()
        big[0] = not big[0]
        return big[0]
    def win_min(): win.minimize()
    def win_max(): return toggle()
    def win_close(): win.destroy()
    def win_print(height):  # receipt straight to the Windows default printer, no print window
        try:
            from System import Func, Type
            f, job = win.native, []
            def send():
                core = f.browser.webview.CoreWebView2
                s = core.Environment.CreatePrintSettings()
                s.PageWidth, s.PageHeight = 80 / 25.4, float(height)  # 80 mm roll, inches
                s.MarginTop = s.MarginBottom = s.MarginLeft = s.MarginRight = 0
                job.append(core.PrintAsync(s))
            f.Invoke(Func[Type](send))
            return bool(job[0].Wait(30000)) and int(job[0].Result) == 0
        except Exception as e:
            print('Direct print:', e)
            return False
    win.expose(win_min, win_max, win_close, win_print)
    def on_ui(w, job):  # window changes must run on the window's own thread
        try:
            from System import Func, Type
            w.native.Invoke(Func[Type](job))
        except Exception as e: print('Window:', e)
    def centre():  # exact size, middle of the screen, set while still hidden
        import ctypes
        from System.Drawing import Point, Size
        from System.Windows.Forms import Screen
        f = splash.native
        try: k = ctypes.windll.user32.GetDpiForWindow(ctypes.c_void_p(f.Handle.ToInt64())) / 96 or 1
        except Exception: k = 1
        f.ClientSize = Size(int(750 * k), int(500 * k))
        a = Screen.PrimaryScreen.WorkingArea
        f.Location = Point(a.X + (a.Width - f.Width) // 2, a.Y + (a.Height - f.Height) // 2)
        rounded(splash)
    def maximise():  # done while hidden, so the software appears already full screen
        from System.Drawing import Rectangle
        from System.Windows.Forms import Screen, FormWindowState
        f = win.native
        s = Screen.PrimaryScreen; a, m = s.WorkingArea, s.Bounds
        f.MaximizedBounds = Rectangle(a.X - m.X, a.Y - m.Y, a.Width, a.Height)
        f.WindowState = FormWindowState.Maximized
        big[0] = True
    def like_windows():  # a frameless window loses normal minimise and taskbar clicks; give them back
        import ctypes
        u = ctypes.windll.user32
        u.GetWindowLongW.argtypes = [ctypes.c_void_p, ctypes.c_int]
        u.SetWindowLongW.argtypes = [ctypes.c_void_p, ctypes.c_int, ctypes.c_long]
        h = win.native.Handle.ToInt64()
        u.SetWindowLongW(h, -16, ctypes.c_long(u.GetWindowLongW(h, -16) | 0x20000 | 0x80000).value)  # minimise box, window menu
    def opacity(w, v):
        def job(): w.native.Opacity = v
        on_ui(w, job)
    def fade(w, start, end):
        for i in range(1, 11):
            opacity(w, start + (end - start) * i / 10)
            time.sleep(0.025)
    def open_main():
        try:
            splash.events.loaded.wait(10)
            try: splash.evaluate_js('go()')
            except Exception as e: print('Opening screen:', e)
            start = time.monotonic()
            time.sleep(3.9)  # then get the software ready while the line finishes
            win.events.loaded.wait(15)
            opacity(win, 0)  # get the software ready while it cannot be seen
            on_ui(win, maximise)
            win.show()
            time.sleep(0.6)  # time to draw, so no white or half-built page shows
            time.sleep(max(0, start + 4.7 - time.monotonic()))  # software appears at 5 seconds
            fade(splash, 1, 0)
        finally:  # whatever happens, the main window must appear, even if one step fails
            def attempt(step):
                try: step()
                except Exception as e: print('Opening:', e)
            attempt(splash.destroy)  # the opening screen is fully gone first
            attempt(win.show)
            attempt(lambda: opacity(win, 1))
            attempt(lambda: on_ui(win, lambda: win.native.Show()))  # last resort, straight from Windows
            attempt(lambda: on_ui(win, like_windows))
    webview.start(open_main, gui='edgechromium')  # returns when the window is closed

def focus():  # opened twice: bring the first window forward
    import ctypes
    u = ctypes.WinDLL('user32'); u.FindWindowW.restype = ctypes.c_void_p
    u.ShowWindow.argtypes = [ctypes.c_void_p, ctypes.c_int]; u.SetForegroundWindow.argtypes = [ctypes.c_void_p]
    h = u.FindWindowW(None, TITLE)
    if h: u.ShowWindow(h, 9); u.SetForegroundWindow(h)
    return bool(h)

try: server = ThreadingHTTPServer((host, PORT), App)
except OSError:
    if not (webview and focus()): show(URL)
    raise SystemExit('Already running.')
threading.Thread(target=gloop, daemon=True).start()
print(f'Running at {URL}  (keep this window open)\nData: {DATA}')
if webview:
    def serve():
        server.serve_forever()
        for w in list(webview.windows): w.destroy()  # asked to quit for an update
    t = threading.Thread(target=serve, daemon=True); t.start()
    try: window(); server.shutdown()
    except Exception as e:
        print('Own window failed:', e); show(URL); t.join()
else:
    if not os.environ.get('BBF_PORT'): show(URL)
    server.serve_forever()
server.server_close()
