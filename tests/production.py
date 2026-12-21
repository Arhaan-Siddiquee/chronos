"""Small, explicit release check. Never scheduled to keep a service awake."""
import hashlib, json, subprocess, urllib.request, urllib.error, time
site="https://chronos-raft-lab.divinejelly32768.chatgpt.site"
api="https://chronos-raft-api.onrender.com"
def request(url,body=None):
    r=urllib.request.Request(url,headers={'Content-Type':'application/json','Origin':site},data=json.dumps(body).encode() if body is not None else None)
    return urllib.request.urlopen(r,timeout=90)
assert b'CHRONOS' in request(site+'/').read()
meta=json.load(request(site+'/release.json'))
file=request(site+'/'+meta['file']).read()
assert len(file)==meta['bytes'] and hashlib.sha256(file).hexdigest()==meta['sha256']
print('Download',len(file),meta['sha256'],flush=True)
info=json.load(request(api+'/healthz'))
print('Platform',info,flush=True)
exe='target/release/chronos'
for i,example in enumerate(json.loads(subprocess.check_output([exe,'examples'])),1):
    start=time.perf_counter()
    with request(api+'/v1/run',example['config']) as r:
        assert r.headers.get('access-control-allow-origin')==site
        remote=json.load(r)
    seconds=time.perf_counter()-start
    local=json.loads(subprocess.check_output([exe,'run',str(i)]))
    assert local==remote,example['name']
    print(i,example['name'],len(local['events']),local['linear'],len(local['issues']),round(seconds,3),flush=True)
try: request(api+'/v1/run',dict(example['config'],nodes=21))
except urllib.error.HTTPError as e:assert e.code==413
else:raise AssertionError('Missing cloud quota')
print('PASS: live web, installer digest, 12 cloud runs, CORS, oversized refusal')

