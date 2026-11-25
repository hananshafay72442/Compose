import * as Y from 'yjs';
export const kinds=['paragraph','heading','list','table','link'];
export function newBlock(id,kind,text=''){
    const map=new Y.Map(), body=new Y.Text();
    map.set('id',id);map.set('kind',kind);map.set('text',body);
    if(text)body.insert(0,text);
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
        return {id,kind,text};
    });
    if(Buffer.byteLength(blocks.map(b=>b.text).join('\n'))>60000)throw Error('Document too long');
    return blocks;
}
