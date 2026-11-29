"""Compare isolated worker process memory using Linux PSS (shared pages apportioned)."""
import json,os,signal,subprocess,sys,tempfile,time
from pathlib import Path
def pss(pid):
    return int(next(line.split()[1] for line in Path(f'/proc/{pid}/smaps_rollup').read_text().splitlines() if line.startswith('Pss:')))
def measure(commands,markers):
    with tempfile.TemporaryDirectory() as directory:
        jobs=[]
        try:
            for i,command in enumerate(commands):
                log=Path(directory)/f'{i}.log'
                with log.open('w') as out:
                    proc=subprocess.Popen([sys.executable,'-m','flask','--app','load_testing.worker_fixture:app',command],stdout=out,stderr=subprocess.STDOUT)
                jobs.append((proc,log))
            deadline=time.monotonic()+30
            while time.monotonic()<deadline:
                if any(proc.poll() is not None for proc,_ in jobs):raise RuntimeError('Worker exited before measurement')
                logs='\n'.join(log.read_text() for _,log in jobs)
                if all(marker in logs for marker in markers):break
                time.sleep(.2)
            else:raise RuntimeError('Workers did not start')
            # Observe two ten-second polling intervals with empty queues.
            samples=[]
            for _ in range(3):
                time.sleep(6)
                if any(proc.poll() is not None for proc,_ in jobs):raise RuntimeError('Worker exited')
                samples.append(round(sum(pss(proc.pid) for proc,_ in jobs)/1024,2))
            logs='\n'.join(log.read_text() for _,log in jobs)
            if 'iteration failed' in logs:raise RuntimeError('Worker iteration failed')
            return samples
        finally:
            for proc,_ in jobs:proc.terminate()
            for proc,_ in jobs:
                try:proc.wait(timeout=5)
                except subprocess.TimeoutExpired:proc.kill();proc.wait()
markers=['Reminder worker started','Moellim worker started']
separate=measure(['reminders-worker','moellim-worker'],markers)
combined=measure(['background-workers'],markers)
result={'environment':'isolated Linux runner, empty SQLite queues, PSS of background processes only','separate_mib':separate,'combined_mib':combined,'separate_final_mib':separate[-1],'combined_final_mib':combined[-1],'difference_mib':round(separate[-1]-combined[-1],2)}
print(json.dumps(result,indent=2))
Path('worker-memory-results.json').write_text(json.dumps(result,indent=2))
if combined[-1]>=separate[-1]:raise SystemExit('No measured memory improvement')
