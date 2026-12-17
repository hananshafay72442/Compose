import {anchorEquation} from './documentEquation.js';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../../api';
import {retryCollaborationTicket} from './collaborationRetry.js';
import { bindDocumentText } from './documentText';
import {bindRichText} from './richDocumentText';
import {blockFormat,seedText,marks,alignments,markActive,formattedRuns,valueMarks,validMark} from './documentFormatting';

const empty = { ready:false, initialized:false, blocks:[], people:[], status:'Connecting', pending:false, canUndo:false, canRedo:false };
export default function useDocumentCollaboration(endpoint, id) {
  const live = useRef(null);
  const [state, setState] = useState(empty);
  useEffect(() => {
    if (!id) return;
    let cancelled = false, provider, doc, undo;
    const controller = new AbortController();
    setState({...empty,endpoint});
    async function connect() {
      try {
        const ticket = await retryCollaborationTicket(
          signal => api(endpoint+'/collaboration-ticket', {method:'POST',body:{},signal}),
          {signal:controller.signal,onRetry:()=>{if(!cancelled)setState(old=>({...old,ready:false,status:'Reconnecting'}));}}
        );
        if(cancelled)return;
        const lib = await import(/* @vite-ignore */ `${location.origin}/compose-collaboration.js`);
        if (cancelled) return;
        doc = new lib.Y.Doc();
        const array = doc.getArray('blocks'), origin = Symbol('document-local-edit');
        undo = new lib.Y.UndoManager(array, { trackedOrigins:new Set([origin]), captureTimeout:450 });
        const stacks = () => { if (!cancelled) setState(old => ({ ...old, canUndo:undo.undoStack.length>0, canRedo:undo.redoStack.length>0 })); };
        const refresh = () => {
          if (cancelled) return;
          const blocks = array.toArray().map(map => ({ id:map.get('id'), kind:map.get('kind'), text:map.get('text').toString(),...blockFormat(map),binding:map.get('text') }));
          setState(old => ({ ...old, blocks, pending:Boolean(provider?.hasUnsyncedChanges) }));
        };
        const people = () => {
          if (cancelled) return;
          const users = [...new Map([...(provider?.awareness?.getStates().values() || [])].filter(s => s.user).map(s => [s.user.id, {...s.user,blockId:s.section || null}])).values()];
          setState(old => ({ ...old, people:users }));
        };
        array.observeDeep(refresh);
        for (const event of ['stack-item-added','stack-item-popped','stack-cleared','stack-item-updated']) undo.on(event, stacks);
        provider = new lib.HocuspocusProvider({ url:`${location.protocol==='https:'?'wss:':'ws:'}//${location.host}/collab`, name:ticket.name, document:doc,
          token:async () => (await api(endpoint+'/collaboration-ticket', {method:'POST',body:{}})).token,
          onSynced:({state:synced}) => { if (!cancelled) { setState(old => ({ ...old,ready:synced!==false,initialized:synced!==false||old.initialized,status:'Connected' })); refresh(); people(); } },
          onStatus:({status}) => { if (!cancelled) setState(old => ({ ...old,status,ready:status==='connected'?old.ready:false })); },
          onAuthenticationFailed:() => { if (!cancelled) setState(old => ({ ...old,ready:false,status:'Access denied' })); },
          onAwarenessUpdate:people, onUnsyncedChanges:refresh });
        provider.setAwarenessField('user', ticket.user);
        live.current = {doc,array,Y:lib.Y,provider,origin,undo,readOnly:ticket.readOnly};
      } catch (error) { if (!cancelled) setState(old => ({ ...old,ready:false,status:error.message })); }
    }
    connect();
    return () => { cancelled=true; controller.abort(); live.current=null; provider?.destroy(); undo?.destroy(); doc?.destroy(); };
  }, [endpoint,id]);
  const bind = useCallback((id, field) => {
    const l=live.current, block=l?.array.toArray().find(map=>map.get('id')===id);
    return block ? (field.tagName==='TEXTAREA'?bindDocumentText:bindRichText)(field,block.get('text'),l.doc,l.origin,l.undo) : undefined;
  }, []);
  const setText = useCallback((id, value) => {
    const l=live.current,block=l?.array.toArray().find(map=>map.get('id')===id);
    if(!block||l.readOnly)return;
    const text=block.get('text'),next=String(value??''),previous=text.toString();
    if(previous===next)return;
    const full=l.array.toArray().map(row=>row===block?next:row.get('text').toString()).join('\n');
    if(new TextEncoder().encode(full).length>60000)return 'The document would exceed its size limit.';
    let start=0,tail=0;
    while(start<previous.length&&start<next.length&&previous[start]===next[start])start++;
    while(tail<previous.length-start&&tail<next.length-start&&previous[previous.length-1-tail]===next[next.length-1-tail])tail++;
    l.doc.transact(()=>{
      const remove=previous.length-start-tail;
      if(remove)text.delete(start,remove);
      const insert=next.slice(start,next.length-tail);
      if(insert)text.insert(start,insert);
    },l.origin);
  }, []);
  const focus = useCallback(id => live.current?.provider.setAwarenessField('section',id || null), []);
  const add = useCallback((kind, after, source) => {
    const l=live.current;if (!l || l.readOnly) return null;
    const id=crypto.randomUUID(), map=new l.Y.Map(), text=new l.Y.Text();
    map.set('id',id);map.set('kind',kind);map.set('text',text);if(source){seedText(text,source);if(source.align)map.set('align',source.align);}
    const index=l.array.toArray().findIndex(row=>row.get('id')===after);
    l.undo.stopCapturing();l.doc.transact(()=>l.array.insert(index<0?l.array.length:index+1,[map]),l.origin);l.undo.stopCapturing();
    return id;
  }, []);
  const remove = useCallback(id => {
    const l=live.current;if(!l||l.readOnly)return;
    const index=l.array.toArray().findIndex(map=>map.get('id')===id);
    if(index>=0){l.undo.stopCapturing();l.doc.transact(()=>l.array.delete(index,1),l.origin);l.undo.stopCapturing();}
  }, []);
  const kind = useCallback((id, kind) => {
    const l=live.current, block=l?.array.toArray().find(map=>map.get('id')===id);
    if(block&&!l.readOnly) l.doc.transact(()=>block.set('kind',kind),l.origin);
  }, []);
  const replace = useCallback(blocks => {
    const l=live.current;if(!l||l.readOnly)return;
    l.undo.stopCapturing();l.doc.transact(()=>{l.array.delete(0,l.array.length);l.array.push(blocks.map(b=>{
      const map=new l.Y.Map(), text=new l.Y.Text();map.set('id',b.id);map.set('kind',b.kind);map.set('text',text);seedText(text,b);if(b.align)map.set('align',b.align);return map;
    }));},l.origin);l.undo.stopCapturing();
  }, []);
  const format = useCallback((id,command,range,value) => {
    const l=live.current,block=l?.array.toArray().find(map=>map.get('id')===id);
    if(!block||l.readOnly||!['paragraph','heading','list'].includes(block.get('kind')))return;
    const text=block.get('text');
    l.undo.stopCapturing();l.doc.transact(()=>{
      if((marks.includes(command)||valueMarks.includes(command))&&range){
        const start=Math.max(0,Math.min(text.length,range.start)),end=Math.max(start,Math.min(text.length,range.end));
        if(end>start){
          if(valueMarks.includes(command)){if(value===null||validMark(command,value))text.format(start,end-start,{[command]:value});}
          else {const enabled=markActive(formattedRuns({text:text.toString(),...blockFormat(block)}),start,end,command);text.format(start,end-start,{[command]:enabled?null:true});}
        }
      }else if(alignments.includes(command)){if(command==='left')block.delete('align');else block.set('align',command);}
      else if(command==='list')block.set('kind',block.get('kind')==='list'?'paragraph':'list');
    },l.origin);l.undo.stopCapturing();
  },[]);
  const equation = useCallback((id,range) => {
    const current=live.current;
    if(!current)return null;
    const apply=anchorEquation(current,id,range);
    return apply && (value=>live.current===current?apply(value):'The document has changed. Please reopen the equation.');
  },[]);
  const undo = useCallback(()=>{const l=live.current;if(l&&!l.readOnly)l.undo.undo();},[]);
  const redo = useCallback(()=>{const l=live.current;if(l&&!l.readOnly)l.undo.redo();},[]);
  return {...(id&&state.endpoint===endpoint?state:empty),bind,focus,setText,add,remove,kind,replace,format,equation,undo,redo};
}
