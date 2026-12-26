import zipfile, hashlib, json, os, glob
os.chdir(os.path.dirname(os.path.abspath(__file__))); os.makedirs('update', exist_ok=True)
keyfile = os.environ.get('BBF_KEY') or r'D:\BagdadKey\signing-key.json'
if not os.path.exists(keyfile): raise SystemExit('Signing key not found: ' + keyfile)
key = json.load(open(keyfile))
compile(open('server.py', encoding='utf-8').read(), 'server.py', 'exec')  # stop if the code is broken
old = json.load(open('update/version.json'))['version'] if os.path.exists('update/version.json') else 0
v = max(int(open('VERSION').read()), old) + 1
with zipfile.ZipFile('update/update.zip', 'w', zipfile.ZIP_DEFLATED) as z:
    z.write('server.py')
    for f in glob.glob('public/**/*', recursive=True): z.write(f)
digest = hashlib.sha256(f'{v}:'.encode() + open('update/update.zip', 'rb').read()).digest()
sig = pow(int.from_bytes(digest, 'big'), int(key['d'], 16), int(key['n'], 16))
json.dump({'version': v, 'signature': hex(sig)}, open('update/version.json', 'w'))
open('VERSION', 'w').write(str(v))
print('Version', v, 'is ready. Now commit and push in GitHub Desktop.')
