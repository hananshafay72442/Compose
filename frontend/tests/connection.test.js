import test from 'node:test';
import assert from 'node:assert/strict';
import {createConnectionMonitor} from '../src/app/connection.js';

test('offline gate stays active until a successful health check',async()=>{
    let online=true,healthy=false,recoveries=0;
    const monitor=createConnectionMonitor({online:()=>online,fetchHealth:()=>healthy,recovered:()=>recoveries++});
    const states=[];monitor.subscribe(()=>states.push(monitor.getSnapshot()));
    online=false;monitor.offline();assert.equal(monitor.getSnapshot(),'offline');
    assert.equal(await monitor.probe(),false);online=true;
    assert.equal(await monitor.probe(),false);assert.equal(monitor.getSnapshot(),'503');
    healthy=true;assert.equal(await monitor.probe(),true);assert.equal(monitor.getSnapshot(),null);
    assert.equal(recoveries,1);assert.deepEqual(states,['offline','503',null]);
});
test('a stale probe cannot dismiss a newer interruption',async()=>{
    let resolve;
    const monitor=createConnectionMonitor({online:()=>true,fetchHealth:()=>new Promise(r=>{resolve=r;})});
    monitor.fail();const pending=monitor.probe();await Promise.resolve();
    monitor.fail();resolve(true);assert.equal(await pending,false);assert.equal(monitor.getSnapshot(),'503');
});
