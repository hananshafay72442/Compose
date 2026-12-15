import {readdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {gzipSync,brotliCompressSync,constants} from 'node:zlib';

const root=new URL('../dist/assets/',import.meta.url);
async function compress(dir){
    for(const entry of await readdir(dir,{withFileTypes:true})){
        const file=join(dir,entry.name);
        if(entry.isDirectory()){await compress(file);continue;}
        if(!/\.(m?js|css|svg|ttf|json|html)$/.test(entry.name))continue;
        const data=await readFile(file);
        if(data.length<1024)continue;
        const variants=[['.gz',gzipSync(data,{level:9})],['.br',brotliCompressSync(data,{params:{[constants.BROTLI_PARAM_QUALITY]:6}})]];
        for(const [ext,bytes] of variants)if(bytes.length<data.length)await writeFile(file+ext,bytes);
    }
}
await compress(decodeURIComponent(root.pathname));
