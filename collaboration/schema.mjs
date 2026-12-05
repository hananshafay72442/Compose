import * as Y from 'yjs';
export const kinds=['paragraph','heading','list','table','link'];
const marks=['bold','italic','underline'];
const aligns=['left','center','right','justify'];
export function newBlock(id,kind,text='',runs,align){
    const map=new Y.Map(), body=new Y.Text();
    map.set('id',id);map.set('kind',kind);map.set('text',body);
    if(runs?.length){let offset=0;for(const run of runs)if(run.text){body.insert(offset,run.text,Object.fromEntries(marks.filter(m=>run[m]===true).map(m=>[m,true])));offset+=run.text.length;}}
    else if(text)body.insert(0,text);
    if(align && align!=='left')map.set('align',align);
    return map;
}
export function project(doc){
    const rows=doc.getArray('blocks').toArray();
    if(rows.length>200)throw Error('Too many blocks');
    const seen=new Set();
    const blocks=rows.map(row=>{
        if(!(row instanceof Y.Map))throw Error('Invalid block');
        const id=row.get('id'),kind=row.get('kind'),body=row.get('text');
        if(typeof id!=='string'||! /^[0-9a-f-]{36}$/.test(id)||seen.has(id)||!kinds.includes(kind)||!(body instanceof Y.Text))throw Error('Invalid block schema');
        seen.add(id);
        const text=body.toString();
        if(text.length>12000)throw Error('Block too long');
        const align=row.get('align');
        if(align!==undefined&&!aligns.includes(align))throw Error('Invalid alignment');
        const runs=body.toDelta().map(part=>{
            if(typeof part.insert!=='string'||!part.insert.length)throw Error('Invalid text run');
            const attrs=part.attributes||{};
            if(Object.entries(attrs).some(([key,value])=>!marks.includes(key)||value!==true))throw Error('Invalid text mark');
            return {text:part.insert,...Object.fromEntries(marks.filter(m=>attrs[m]===true).map(m=>[m,true]))};
        });
        if(runs.map(run=>run.text).join('')!==text)throw Error('Invalid text projection');
        return {id,kind,text,...(runs.some(run=>marks.some(m=>run[m]))?{runs}:{}),...(align&&align!=='left'?{align}:{})};
    });
    if(Buffer.byteLength(blocks.map(b=>b.text).join('\n'))>60000)throw Error('Document too long');
    return blocks;
}
