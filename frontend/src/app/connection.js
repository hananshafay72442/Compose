// One connection state for the entire mounted application. Health checks never retry writes.
export function createConnectionMonitor({online,fetchHealth,recovered=()=>{}}) {
    let code=online()?null:'offline', generation=0, pending=null;
    const listeners=new Set();
    function publish(next) {
        if(code===next)return;
        const previous=code;code=next;
        for(const listener of listeners)listener();
        if(previous&&!next)recovered();
    }
    function fail() {
        generation++;
        publish(online()?'503':'offline');
    }
    function offline() {
        generation++;
        publish('offline');
    }
    function probe() {
        if(!online()){offline();return Promise.resolve(false);}
        if(pending)return pending;
        const started=generation;
        pending=Promise.resolve().then(fetchHealth).then(ok=>{
            if(!online()){offline();return false;}
            if(started!==generation)return false;
            publish(ok?null:'503');return Boolean(ok);
        }).catch(()=>{
            if(started===generation)publish(online()?'503':'offline');
            return false;
        }).finally(()=>{pending=null;});
        return pending;
    }
    return {getSnapshot:()=>code,subscribe:listener=>{listeners.add(listener);return()=>listeners.delete(listener);},fail,offline,probe};
}
export const connection=createConnectionMonitor({
    online:()=>typeof navigator==='undefined'||navigator.onLine!==false,
    fetchHealth:async()=>{
        const response=await fetch('/api/health',{cache:'no-store',credentials:'same-origin',signal:AbortSignal.timeout(5000)});
        return response.ok&&(await response.json()).status==='ok';
    },
    recovered:()=>window.dispatchEvent(new Event('compose:connection-restored')),
});
export async function connectionFetch(input,options) {
    try {
        const response=await fetch(input,options);
        // A feature-specific 503 need not mean the entire site is unavailable.
        if([502,503,504].includes(response.status)&&typeof window!=='undefined')void connection.probe();
        return response;
    } catch(cause) {
        if(options?.signal?.aborted||cause?.name==='AbortError')throw cause;
        if(typeof window!=='undefined')connection.fail();
        throw Object.assign(new Error('Could not reach the server. Please try again.',{cause}),{code:'network_error'});
    }
}
