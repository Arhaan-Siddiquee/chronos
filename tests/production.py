"""Read-only release verification. Does not require a production credential."""
import io, zipfile
import urllib.request as http, urllib.error, json, hashlib, pathlib
site = 'https://chronos-raft-lab.onrender.com'
api = 'https://chronos-raft-api.onrender.com'
def get(path):
    return http.urlopen(site+'/'+path,timeout=40).read()
assert b'CHRONOS' in get('')
app=get('app.js')
assert b'Checking session' in app and b'Import project' in app
assert len(get('repository-worker.js')) > 100000
with zipfile.ZipFile(io.BytesIO(get('checkout.zip'))) as archive:
    assert len(archive.namelist())==4
    for path in archive.namelist():
        assert archive.read(path)==pathlib.Path('examples',path).read_bytes()
assert len(json.loads(get('preview.json'))['events'])==450
assert get('CHRONOS-Quickstart.pdf')==pathlib.Path('docs/CHRONOS-Quickstart.pdf').read_bytes()
config=json.loads(get('duplicate-debit.chronos'))['config']
meta=json.loads(get('release.json'))
binary=http.urlopen('https://chronos-raft-lab.divinejelly32768.chatgpt.site/'+meta['file'],timeout=60).read()
assert len(binary)==meta['bytes'] and hashlib.sha256(binary).hexdigest()==meta['sha256']
for attempt in range(4):
    try:
        health=json.load(http.urlopen(api+'/healthz', timeout=95))
        assert health['database']
        break
    except (urllib.error.URLError,TimeoutError):
        if attempt==3:raise
for path in ['run','stream','session','projects']:
    body=json.dumps(config).encode() if path in ['run','stream'] else None
    req=http.Request(api+'/v1/'+path,data=body,headers={'Origin':site,'Content-Type':'application/json'})
    try:http.urlopen(req,timeout=45)
    except urllib.error.HTTPError as e:
        assert e.code==401 and e.headers.get('access-control-allow-origin')==site, (path,e.code)
    else:raise AssertionError('Anonymous access to '+path)
print('PASS website, preview, example, PDF, installer digest, database health, CORS and access controls')
