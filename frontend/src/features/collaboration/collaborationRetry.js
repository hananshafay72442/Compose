// Only retry the short-lived, side-effect-free collaboration ticket request.
export function retryableTicketError(error){
  return error?.code==='network_error'||error?.name==='TimeoutError'||[408,429,500,502,503,504].includes(error?.status);
}
function delay(ms,signal){
  return new Promise((resolve,reject)=>{
    if(signal.aborted){reject(signal.reason);return;}
    const abort=()=>{clearTimeout(timer);signal.removeEventListener('abort',abort);reject(signal.reason);};
    const timer=setTimeout(()=>{signal.removeEventListener('abort',abort);resolve();},ms);
    signal.addEventListener('abort',abort,{once:true});
  });
}
export async function retryCollaborationTicket(request,{signal,onRetry=()=>{},sleep=delay}){
  let failures=0;
  for(;;){
    signal.throwIfAborted();
    try{
      const ticket=await request(AbortSignal.any([signal,AbortSignal.timeout(10000)]));
      signal.throwIfAborted();
      return ticket;
    }catch(error){
      signal.throwIfAborted();
      if(!retryableTicketError(error))throw error;
      const wait=error.status===429?10000:Math.min(10000,1000*2**Math.min(failures,4));
      failures++;
      onRetry(error,wait);
      await sleep(wait,signal);
    }
  }
}
