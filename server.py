import json, os, re, sqlite3, shutil, threading, webbrowser, datetime, glob
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from urllib.parse import urlparse, parse_qs, unquote

import sys
if sys.stdout is None: sys.stdout = sys.stderr = open(os.devnull, 'w')  # runs without a black window
def show(url):
    try: os.startfile('msedge', arguments=f'--app={url}')  # own window, like software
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
c.close(); latest()

class App(SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=os.path.join(HERE, 'public'), **k)
    def log_message(self, *a): pass
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store'); super().end_headers()
    def reply(self, data, status=200):
        body = json.dumps(data).encode()
        self.send_response(status); self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(body))); self.end_headers(); self.wfile.write(body)
    def do_GET(self):
        u = urlparse(self.path)
        if u.path != '/api/data': return super().do_GET()
        d = parse_qs(u.query).get('date', [''])[0]
        c = connect()
        rows = lambda q, a=(): [dict(r) for r in c.execute(q, a)]
        out = {'orders': rows("SELECT * FROM orders WHERE date BETWEEN date(?,'-6 day') AND ?", (d, d)), 'products': rows('SELECT * FROM products')}
        c.close(); self.reply(out)
    def do_POST(self):
        origin = self.headers.get('Origin')
        if origin and urlparse(origin).netloc != self.headers.get('Host'): return self.reply({}, 403)
        allowed = bool(cfg['PASSWORD']) and unquote(self.headers.get('x-pass', '')) == cfg['PASSWORD']
        if self.path == '/api/quit' and self.client_address[0] == '127.0.0.1':  # restart after an update
            self.reply({}); return threading.Thread(target=self.server.shutdown).start()
        try:
            b = json.loads(self.rfile.read(int(self.headers['Content-Length'])))
            with lock:
                c = connect()
                try:
                    if self.path == '/api/product':
                        if not allowed: return self.reply({}, 401)
                        if int(b['code']) <= 0 or not b['en']: raise ValueError
                        daily()
                        with c: c.execute('INSERT OR REPLACE INTO products VALUES(?,?,?,?,?)', (int(b['code']), b.get('bn', ''), b['en'], b['unit'], 1 if b.get('deleted') else 0))
                    elif self.path == '/api/order':
                        date, branch = b['date'], int(b['branch'])
                        if not re.fullmatch(r'\d{4}-\d\d-\d\d', date) or not 1 <= branch <= 6: raise ValueError
                        rows = [(date, branch, int(k), float(v), datetime.datetime.now().astimezone().isoformat()) for k, v in b['items'].items() if 0 < float(v) < 100000]
                        if c.execute('SELECT 1 FROM orders WHERE date=? AND branch=?', (date, branch)).fetchone() and not allowed:
                            return self.reply({}, 401)
                        daily()
                        with c:
                            c.execute('DELETE FROM orders WHERE date=? AND branch=?', (date, branch))
                            c.executemany('INSERT INTO orders VALUES(?,?,?,?,?)', rows)
                    else: return self.reply({}, 404)
                finally: c.close()
                latest()
        except (ValueError, KeyError, TypeError): return self.reply({}, 400)
        self.reply({'ok': True})

PORT = int(os.environ.get('BBF_PORT', 8765))
host = '0.0.0.0' if cfg['NETWORK'].lower() == 'yes' else '127.0.0.1'
try: server = ThreadingHTTPServer((host, PORT), App)
except OSError:
    show(f'http://localhost:{PORT}'); raise SystemExit('Already running.')
print(f'Running at http://localhost:{PORT}  (keep this window open)\nData: {DATA}')
if not os.environ.get('BBF_PORT'): show(f'http://localhost:{PORT}')
server.serve_forever(); server.server_close()
