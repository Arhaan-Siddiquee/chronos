"""Local wall time and process metrics, including CLI startup and report serialization."""
import json,subprocess,time,tempfile,os,resource
with tempfile.TemporaryDirectory() as tmp:
    path=os.path.join(tmp,'workload.json')
    for n in [3,5,9,15]:
        config=dict(duration=20000,nodes=n,seed=42,actions=[dict(at=400+100*i,op='add',id=f'T{i}',key='x',value=1) for i in range(128)])
        with open(path,'w') as f:json.dump(config,f)
        start=time.perf_counter()
        before=resource.getrusage(resource.RUSAGE_CHILDREN)
        data=subprocess.check_output(['target/release/chronos','run',path])
        elapsed=time.perf_counter()-start
        after=resource.getrusage(resource.RUSAGE_CHILDREN)
        cpu=after.ru_utime+after.ru_stime-before.ru_utime-before.ru_stime
        r=json.loads(data)
        print(json.dumps(dict(replicas=n,events=len(r['events']),complete=r['complete'],bytes=len(data),wall_ms=round(elapsed*1000,2),cpu_ms=round(cpu*1000,2),peak_child_kib=after.ru_maxrss,replies=r['metrics']['replies'],messages=r['metrics']['messages'],disk_mutations=r['metrics']['writes'])))

