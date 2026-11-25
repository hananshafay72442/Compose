import http from 'node:http';
import httpProxy from 'http-proxy';
const flask='http://127.0.0.1:5000',collab='http://127.0.0.1:'+Number(process.env.COLLAB_PORT||1234);
const proxy=httpProxy.createProxyServer({ws:true});
proxy.on('error',(_err,_req,res)=>{if(res?.writeHead&&!res.headersSent){res.writeHead(502);res.end('Service temporarily unavailable');}else res?.destroy?.();});
const path=req=>new URL(req.url,'http://localhost').pathname;
const server=http.createServer((req,res)=>{
    if(path(req).startsWith('/internal/')||path(req)==='/collab'){res.writeHead(404);res.end();return;}
    proxy.web(req,res,{target:flask});
});
server.on('upgrade',(req,socket,head)=>{
    const p=path(req);
    if(p==='/collab'||p==='/collab/')proxy.ws(req,socket,head,{target:collab});
    else if(p.startsWith('/socket.io/'))proxy.ws(req,socket,head,{target:flask});
    else socket.destroy();
});
server.listen(Number(process.env.PORT||10000),'0.0.0.0');
