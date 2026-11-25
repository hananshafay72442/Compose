import http from 'node:http';
import httpProxy from 'http-proxy';
const flask='http://127.0.0.1:5000',collab='http://127.0.0.1:'+Number(process.env.COLLAB_PORT||1234);
const proxy=httpProxy.createProxyServer({ws:true});
// Both sides of a failed WebSocket upgrade can disappear while data is in
// flight. Handle errors on the actual sockets, not only on the proxy emitter.
const guarded=new WeakSet();
function guard(socket){
    if(!socket||guarded.has(socket))return;
    guarded.add(socket);
    socket.on('error',err=>{
        if(!['EPIPE','ECONNRESET','ERR_STREAM_DESTROYED'].includes(err.code))console.warn('Gateway socket error:',err.code||err.name);
        socket.destroy();
    });
}
proxy.on('proxyReqWs',(upstream,req,socket)=>{
    guard(socket);
    upstream.on('socket',guard);
    guard(upstream.socket);
    upstream.on('response',response=>response.on('error',()=>socket.destroy()));
});
proxy.on('error',(err,req,res)=>{
    if(!['EPIPE','ECONNRESET','ERR_STREAM_DESTROYED'].includes(err.code))console.warn('Gateway proxy error:',err.code||err.name);
    if(res?.writeHead&&!res.headersSent&&!res.destroyed){res.writeHead(502);res.end('Service temporarily unavailable');}
    else res?.destroy?.();
});
const path=req=>new URL(req.url,'http://localhost').pathname;
const server=http.createServer((req,res)=>{
    if(path(req).startsWith('/internal/')||path(req)==='/collab'){res.writeHead(404);res.end();return;}
    proxy.web(req,res,{target:flask});
});
server.on('connection',guard);
server.on('clientError',(_err,socket)=>socket.destroy());
server.on('upgrade',(req,socket,head)=>{
    guard(socket);
    const p=path(req);
    if(p==='/collab'||p==='/collab/')proxy.ws(req,socket,head,{target:collab});
    else if(p.startsWith('/socket.io/'))proxy.ws(req,socket,head,{target:flask});
    else socket.destroy();
});
server.listen(Number(process.env.PORT||10000),'0.0.0.0');
