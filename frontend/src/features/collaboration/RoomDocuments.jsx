import EquationEditor from '../equations/EquationEditor';
import {editRange,equationShortcut} from '../equations/equationText';
import Skeleton, { SkeletonBar } from '../../components/Skeleton';
import {useEffect,useLayoutEffect,useState,useRef,useCallback,useMemo,useId} from 'react';
import {useSearchParams} from 'react-router';
import {api,apiRequest} from '../../api';
import Modal from '../../components/Modal';
import Icon from './DocumentIcon';
import DocumentBlock,{RenderBlock} from './DocumentBlock';
import {printDocument} from './printDocument';
import {blockTypes} from './documentTypes';
import DocumentReview from './DocumentReview';
import useDocumentCollaboration from './useDocumentCollaboration';
import styles from './Documents.module.css';
import DocumentFormatTools from './DocumentFormatTools';
import {canonicalBlock,richKind,formattedRuns,markActive,selectionValue} from './documentFormatting';
import {selectionOffsets,selectedText,setOffsets} from './richDocumentText';

const templates=[['blank','Blank document','Start with a clean page.'],['proposal','Project proposal','Problem, objectives and scope.'],['minutes','Meeting minutes','Agenda, decisions and actions.'],['study','Study notes','Concepts, questions and notes.'],['report','Report','Introduction, findings and conclusion.']];
const canonical=blocks=>JSON.stringify(blocks.map(canonicalBlock));
const initials=name=>name.split(' ').map(word=>word[0]).join('').slice(0,2);
function updated(value){return new Date(value).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'});}

export default function RoomDocuments({room,revision,libraryNavigation}) {
  const [params,setParams]=useSearchParams();
  const requested=params.get('document')||'', id=/^[1-9]\d{0,9}$/.test(requested)&&Number(requested)<=2147483647?Number(requested):0;
  const root=`/room/${encodeURIComponent(room.token)}/documents`, endpoint=`${root}/${id}`;
  const [list,setList]=useState(null),[data,setData]=useState(null),[error,setError]=useState(''),[notice,setNotice]=useState('');
  const [dialog,setDialog]=useState(()=>params.get('newDocument')==='1'&&!room.archived?{type:'create',title:'',topic:'',template:'blank'}:null),[busy,setBusy]=useState(false),[query,setQuery]=useState(''),[sort,setSort]=useState('updated');
  const [commentFilter,setCommentFilter]=useState('open');
  const [active,setActive]=useState(null),[tab,setTab]=useState('review'),[sidebar,setSidebar]=useState(false);
  const [online,setOnline]=useState(navigator.onLine),[folders,setFolders]=useState(null),[restoring,setRestoring]=useState(false);
  const route=useRef(id),dirty=useRef(false),review=useRef(null),insert=useRef(null),exportMenu=useRef(null),pollNow=useRef(null);
  const insertId=useId(),exportId=useId();
  const formatMenu=useRef(null), selectionRef=useRef(null);
  const [equation,setEquation]=useState(null), restoreEquation=useRef(null);
  const [selection,setSelection]=useState(null);
  const readOnly=Boolean(room.archived), current=data?.id===id?data:null;
  const collab=useDocumentCollaboration(endpoint,id);
  const blocks=useMemo(()=>current?(collab.initialized?collab.blocks:current.blocks):[],[current,collab.initialized,collab.blocks]);
  const activeBlock=blocks.some(block=>block.id===active)?active:null;
  const activeRow=blocks.find(block=>block.id===activeBlock);
  const focusSection=collab.focus;
  useEffect(()=>{focusSection(activeBlock);},[activeBlock,focusSection]);
  const persisted=Boolean(current&&canonical(current.blocks)===canonical(collab.blocks));
  const unsaved=Boolean(id&&(collab.pending||collab.initialized&&!persisted));
  useLayoutEffect(()=>{route.current=id;dirty.current=unsaved;},[id,unsaved]);
  const editable=Boolean(current&&collab.ready&&!readOnly&&!restoring);
  const canRestore=Boolean(current&&(room.role==='owner'||room.role==='admin'||current.authorId===room.userId));
  const words=useMemo(()=>blocks.reduce((n,b)=>n+(b.text.trim()?b.text.trim().split(/\s+/u).length:0),0),[blocks]);
  const comments=current?.comments.filter(c=>!c.parentId&&!c.resolved)||[];
  const update=useCallback(result=>{if(route.current===result.id)setData(old=>!old||old.id!==result.id||old.revision<=result.revision?result:old);},[]);
  const loadList=useCallback(async()=>{try{const result=await api(root);setList(result.documents);}catch(error){setError(error.message);}},[root]);
  useEffect(()=>{const timer=setTimeout(loadList,0);return()=>clearTimeout(timer);},[loadList,revision]);
  useEffect(()=>{
    const before=event=>{if(dirty.current){event.preventDefault();event.returnValue='';}};
    const change=()=>setOnline(navigator.onLine);
    window.addEventListener('beforeunload',before);window.addEventListener('online',change);window.addEventListener('offline',change);
    return()=>{window.removeEventListener('beforeunload',before);window.removeEventListener('online',change);window.removeEventListener('offline',change);};
  },[]);
  useEffect(()=>{
    if(!id)return;
    const controller=new AbortController();let inFlight=false,last=0;
    async function poll(force=false){
      if(inFlight||controller.signal.aborted||document.hidden)return;
      const interval=dirty.current?2000:12000;if(!force&&Date.now()-last<interval)return;
      inFlight=true;last=Date.now();
      try{const result=await api(endpoint,{signal:controller.signal});if(!controller.signal.aborted){update(result);setOnline(true);setError(old=>old==='Could not reach the server. Please try again.'?'':old);}}
      catch(error){if(!controller.signal.aborted){setOnline(error.code==='network_error'?false:navigator.onLine);setError(error.message);if([401,404].includes(error.status))setData(null);}}
      finally{inFlight=false;}
    }
    pollNow.current=()=>poll(true);poll(true);const timer=setInterval(()=>poll(),2000);
    const visible=()=>{if(!document.hidden)poll(true);};document.addEventListener('visibilitychange',visible);window.addEventListener('compose:connection-restored',visible);
    return()=>{controller.abort();clearInterval(timer);pollNow.current=null;document.removeEventListener('visibilitychange',visible);window.removeEventListener('compose:connection-restored',visible);};
  },[endpoint,id,revision,update]);
  async function action(fn){if(busy)return null;setBusy(true);setError('');try{const result=await fn();if(result?.blocks&&typeof result.revision==='number'&&result.id===id)update(result);return result;}catch(error){setError(error.message);return null;}finally{setBusy(false);}}
  function open(next){if(unsaved&&!window.confirm('Changes are still saving. Leave this document?'))return;setData(null);setActive(null);setSidebar(false);setDialog(null);setError('');setNotice('');const nextParams=new URLSearchParams(params);nextParams.delete('newDocument');if(next)nextParams.set('document',next);else nextParams.delete('document');setParams(nextParams);}
  function closeDialog(){setDialog(null);setError('');if(params.has('newDocument'))setParams(current=>{const next=new URLSearchParams(current);next.delete('newDocument');return next;},{replace:true});}
  function activate(blockId){if(blockId!==active){selectionRef.current=null;setSelection(null);if(formatMenu.current?.matches(':popover-open'))formatMenu.current.hidePopover();}setActive(blockId);collab.focus(blockId);}
  const rememberSelection=useCallback((blockId,field)=>{
    const range=selectionOffsets(field);if(!range)return;
    const next={id:blockId,...range},previous=selectionRef.current;
    if(previous?.id===next.id&&previous.start===next.start&&previous.end===next.end)return;
    selectionRef.current=next;setSelection(next);
  },[]);
  function contextFormat(event,blockId,field){
    const range=selectionOffsets(field);
    if(!editable||!range||range.start===range.end)return;
    event.preventDefault();rememberSelection(blockId,field);
    const menu=formatMenu.current;if(!menu)return;
    menu.style.left=Math.max(8,Math.min(event.clientX,innerWidth-225))+'px';
    menu.style.top=Math.max(8,event.clientY)+'px';
    if(!menu.matches(':popover-open'))menu.showPopover();
    menu.style.top=Math.max(8,Math.min(event.clientY,innerHeight-menu.getBoundingClientRect().height-8))+'px';
  }
  function applyFormat(command,blockId=activeBlock,field=null,value){
    if(!editable||!blockId)return;
    const range=field?selectionOffsets(field):selectionRef.current?.id===blockId?selectionRef.current:null;
    if(formatMenu.current?.matches(':popover-open'))formatMenu.current.hidePopover();
    if(range&&['fontSize','color','highlight'].includes(command)){
      const editor=document.getElementById('document-block-'+blockId)?.querySelector('[data-document-input]');
      if(editor?.isContentEditable){editor.focus({preventScroll:true});setOffsets(editor,range.start,range.end);}
    }
    collab.format(blockId,command,range,value);
  }
  const selectedRange=selection?.id===activeBlock&&selection.end>selection.start?selection:null;
  const formatActive=activeRow?{list:activeRow.kind==='list',[activeRow.align||'left']:true,...(selectedRange?{...Object.fromEntries(['bold','italic','underline'].map(mark=>[mark,markActive(formattedRuns(activeRow),selectedRange.start,selectedRange.end,mark)])),...Object.fromEntries(['fontSize','color','highlight'].map(mark=>[mark,selectionValue(formattedRuns(activeRow),selectedRange.start,selectedRange.end,mark)]))}: {})}:{};
  const formatDisabled=!editable||!activeRow||!richKind(activeRow.kind);
  function openEquation(block=activeRow,range,reopen=false,anchor=null){
    if(!editable)return;
    insert.current?.hidePopover();
    const target=block || blocks.find(row=>richKind(row.kind));
    if(target?.kind==='table'){
      const section=document.getElementById('document-block-'+target.id);
      const cell=section?.querySelector('.eq-cell:focus-within') || section?.querySelector('.eq-cell');
      cell?.querySelector('button')?.click();
      return;
    }
    if(!target||!richKind(target.kind)){
      setEquation({initial:editRange('',{start:0,end:0}),documentId:id});
      return;
    }
    const editor=document.getElementById('document-block-'+target.id)?.querySelector('[data-document-input]');
    const saved=selectionRef.current;
    const at=range || selectionOffsets(editor) || (saved?.id===target.id?saved:null)
      || {start:target.text.length,end:target.text.length};
    const initial=editRange(target.text,at,reopen);
    const apply=collab.equation(target.id,initial);
    if(!apply)return;
    activate(target.id);
    setEquation({initial:{...initial,anchor},apply,blockId:target.id,documentId:id});
  }
  function finishEquation(raw){
    let blockId=equation.blockId;
    let point;
    if(raw!==undefined){
      if(!editable)return 'Wait for the document to reconnect, then try again.';
      if(equation.apply){
        point=equation.apply(raw);
        if(typeof point==='string')return point;
      }else{
        if(blocks.length>=200)return 'This document has reached 200 sections.';
        if(new TextEncoder().encode([...blocks.map(b=>b.text),raw].join('\n')).length>60000)return 'The document would exceed its size limit.';
        blockId=collab.add('paragraph',activeBlock,raw);
        if(!blockId)return 'This document is read only.';
        activate(blockId);
        point=raw.length;
      }
    }
    restoreEquation.current={blockId,start:point??equation.initial.start,end:point??equation.initial.end};
    setEquation(null);
  }
  useEffect(()=>{
    if(equation||!restoreEquation.current)return;
    const {blockId,start,end}=restoreEquation.current;
    restoreEquation.current=null;
    const field=document.getElementById('document-block-'+blockId)?.querySelector('[data-document-input]');
    if(!field?.isContentEditable)return;
    field.focus();
    setOffsets(field,start,end);
  },[equation]);
  function jump(blockId){document.getElementById(`document-block-${blockId}`)?.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});activate(blockId);}
  function showTools(next='review'){setTab(next);setSidebar(true);if(matchMedia('(max-width:1099px)').matches)requestAnimationFrame(()=>review.current?.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'}));}
  function comment(blockId,quote='',parentId){
    if(quote===null){setCommentFilter('open');showTools('review');jump(blockId);return;}
    const target=blockId||activeBlock||blocks[0]?.id;if(!target)return;
    if(unsaved){setNotice('Wait for “Saved” before posting a comment on the latest text.');return;}
    if(!blockId&&activeBlock){const field=document.querySelector(`[data-document-input="${activeBlock}"]`);if(field)quote=selectedText(field).slice(0,500);}
    setError('');setDialog({type:'comment',blockId:target,quote,parentId,body:''});
  }
  function add(kind){if(!editable)return;if(blocks.length>=200){setError('This document has reached 200 sections. Create another document to continue.');return;}const next=collab.add(kind,activeBlock);if(next)activate(next);insert.current?.hidePopover();}
  function duplicate(block){if(blocks.length>=200){setError('This document has reached 200 sections. Create another document to continue.');return;}const next=collab.add(block.kind,block.id,block);if(next)activate(next);}
  async function sharing(){setError('');setFolders(null);setDialog({type:'share',folderId:''});try{const result=await api(`/room/${encodeURIComponent(room.token)}/resources?folder=root`);setFolders(result.folders);}catch(error){setError(error.message);}}
  async function download(){exportMenu.current?.hidePopover();const result=await action(async()=>{const response=await apiRequest(`${endpoint}/export.docx`);let blob=await response.blob();
    if(blocks.some(block=>/[⁅\\]/.test(block.text))){
      const {wordEquations}=await import('../equations/wordExport.js');
      blob=await wordEquations(blob);
    }
    const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=`${current.title.replace(/[\\/:*?"<>|]/g,'').slice(0,140)||'Document'}.docx`;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);return true;});if(result)setNotice('Word document downloaded. The live version stays in Compose.');}
  function print(){exportMenu.current?.hidePopover();const popup=window.open('','_blank');if(!popup){setError('Allow popups to print this document.');return;}printDocument(popup,current,blocks);}
  async function previewCheckpoint(row){const result=await action(()=>api(`${endpoint}/checkpoints/${row.id}`));if(result)setDialog({type:'version',snapshot:result});}
  async function restore(snapshot){if(!window.confirm('Restore this checkpoint for everyone? A recovery checkpoint of the current saved document is created first.'))return;setRestoring(true);const result=await action(()=>api(`${endpoint}/checkpoints/${snapshot.id}/restore`,{method:'POST',body:{revision:current.revision}}));if(result){if(result.restoreBlocks)collab.replace(result.restoreBlocks);setDialog(null);setNotice('Checkpoint restored. A recovery copy is in History.');}setRestoring(false);}
  async function submit(event){event.preventDefault();const values=dialog;let result;
    if(values.type==='create'){result=await action(()=>api(root,{method:'POST',body:{title:values.title,topic:values.topic,template:values.template}}));if(result){open(result.id);update(result);loadList();}}
    if(values.type==='metadata'){result=await action(()=>api(endpoint,{method:'PATCH',body:{action:'metadata',title:values.title,topic:values.topic,revision:values.revision}}));if(result){setDialog(null);loadList();}}
    if(values.type==='comment'){result=await action(()=>api(`${endpoint}/comments`,{method:'POST',body:{blockId:values.blockId,quote:values.quote,parentId:values.parentId,body:values.body}}));if(result){setDialog(null);if(!values.parentId)setCommentFilter('open');showTools('review');}}
    if(values.type==='checkpoint'){result=await action(()=>api(`${endpoint}/checkpoints`,{method:'POST',body:{name:values.name,revision:current.revision}}));if(result){setDialog(null);setNotice('Checkpoint saved. You can preview it in History.');showTools('history');}}
    if(values.type==='share'){result=await action(()=>api(`${endpoint}/library`,{method:'POST',body:{folderId:values.folderId?Number(values.folderId):null}}));if(result){setDialog(null);setNotice(result.status==='pending'?'Shared to the library. A room admin must approve it before everyone can see it.':'Live document added to the resource library. Opening it always shows the latest version.');}}
  }
  const documents=(list||[]).filter(row=>`${row.title} ${row.topic}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())).sort((a,b)=>sort==='name'?a.title.localeCompare(b.title):Date.parse(b.updatedAt)-Date.parse(a.updatedAt));
  const status=!online?'Offline · reconnecting':!collab.ready?(collab.status==='Connecting'||collab.status==='connecting'?'Connecting…':`Connection: ${collab.status}`):unsaved?'Saving changes…':'Saved';
  return <section className={styles.page} data-editor={Boolean(current)}>
    {!id?<><header className={styles.listHeader}><div className={styles.listIntro}><span className={styles.documentBadge}><Icon/></span><div><h1>{libraryNavigation?'Resource Library':'Documents'}</h1><p>One place to write, review and build on your team’s ideas.</p></div></div>{!readOnly&&<button type="button" className={styles.primary} onClick={()=>{setError('');setDialog({type:'create',title:'',topic:'',template:'blank'});}}><Icon name="plus"/>New document</button>}</header>
      {libraryNavigation}
      <div className={styles.listToolbar}><label data-search-field className={styles.search}><Icon name="search"/><input type="search" aria-label="Find a document" placeholder="Find a document…" value={query} onChange={event=>setQuery(event.target.value)}/></label><span className={styles.resultCount}>{list?`${documents.length} document${documents.length===1?'':'s'}`:'Loading…'}</span><label className={styles.sort}>Sort<select aria-label="Sort documents" value={sort} onChange={event=>setSort(event.target.value)}><option value="updated">Last edited</option><option value="name">Name</option></select></label></div>
      {list===null&&!error&&<Skeleton label="Loading documents" className={styles.documentList}>
        {[61,54,72].map(width=><div className={styles.documentCard} key={width}>
          <SkeletonBar width={42} height={42} shape="control"/>
          <span className={styles.documentInfo}><SkeletonBar width={width+'%'} height={16}/><SkeletonBar width="53%" height={12}/></span>
          <SkeletonBar className={styles.cardMeta} width={70} height={11}/><SkeletonBar width={16} height={15}/>
        </div>)}
      </Skeleton>}
      {list&&documents.length===0&&<div className={styles.empty}><span className={styles.emptyIcon}><Icon/></span><h2>{query?'No matching documents':'A shared page for your next idea'}</h2><p>{query?'Try a different title or topic.':'Start from a blank page, a report or meeting notes. Everyone in the room can contribute.'}</p>{query?<button className={styles.secondary} onClick={()=>setQuery('')}>Clear search</button>:!readOnly&&<button className={styles.primary} onClick={()=>setDialog({type:'create',title:'',topic:'',template:'blank'})}><Icon name="plus"/>Create a document</button>}</div>}
      <div className={styles.documentList}>{documents.map(row=><button type="button" className={styles.documentCard} key={row.id} onClick={()=>open(row.id)}><span className={styles.fileIcon}><Icon/></span><span className={styles.documentInfo}><strong>{row.title}</strong><span>{row.topic||'Shared room document'}</span></span><span className={styles.cardMeta}><time dateTime={row.updatedAt}>Edited {updated(row.updatedAt)}</time></span><span className={styles.openArrow}><Icon name="back"/></span></button>)}</div>
    </>:null}
    {Boolean(id)&&!current&&!error&&<Skeleton label="Opening document">
      <div className={styles.documentHeader}><SkeletonBar width={135} height={18}/></div>
      <div className={styles.toolbar}><SkeletonBar width={110} height={33} shape="control"/><SkeletonBar width={144} height={33} shape="control"/></div>
      <div className={styles.paper}><div className={styles.paperTitle}><SkeletonBar width="56%" height={30}/></div>
        <div className="compose-skeleton-lines"><SkeletonBar width="91%" height={14}/><SkeletonBar width="78%" height={14}/><SkeletonBar width="47%" height={14}/></div>
      </div>
    </Skeleton>}
    {current&&<><header className={styles.documentHeader}><div className={styles.breadcrumb}><button type="button" className={styles.textButton} onClick={()=>open(0)}><Icon name="back"/>Documents</button><span>/</span><span>Live document</span></div><span className={styles.mobileSync} aria-hidden="true"><i data-state={!online||!collab.ready?'offline':unsaved?'saving':'saved'}/>{status}</span></header>
      {readOnly&&<p className={styles.notice}>This room is archived. You can read, review history and export the saved document.</p>}
      <div className={styles.editorLayout} data-sidebar={sidebar}><div className={styles.editorColumn} onKeyDown={event=>{
        if(editable&&equationShortcut(event)){
          event.preventDefault();
          openEquation(undefined,undefined,event.shiftKey);
          return;
        }
        if(!editable||event.defaultPrevented||event.nativeEvent?.isComposing||event.altKey||!(event.ctrlKey||event.metaKey))return;
        const key=event.key.toLowerCase();
        if(key!=='z'&&key!=='y')return;
        event.preventDefault();
        if(key==='y'||event.shiftKey)collab.redo();else collab.undo();
      }}><div className={styles.toolbar} role="toolbar" aria-label="Document editing tools">
        <div className={styles.toolGroup}><button type="button" className={styles.insertButton} popoverTarget={insertId} disabled={!editable}><Icon name="plus"/>Insert<Icon name="down"/></button><div id={insertId} ref={insert} popover="auto" className={styles.insertMenu} onToggle={event=>{if((event.newState||event.nativeEvent?.newState)==='open'){const r=event.target.previousElementSibling.getBoundingClientRect();insert.current.style.left=Math.max(8,Math.min(r.left,innerWidth-208))+'px';insert.current.style.top=Math.max(8,Math.min(r.bottom+6,innerHeight-300))+'px';}}}>{blockTypes.map(([kind,label])=><button type="button" key={kind} onClick={()=>add(kind)}><Icon name={kind}/>{label}</button>)}<button type="button" onClick={()=>openEquation()}><Icon name="equation"/>Equation</button></div>{activeBlock&&<select aria-label="Active section type" disabled={!editable} value={blocks.find(b=>b.id===activeBlock)?.kind||'paragraph'} onChange={event=>collab.kind(activeBlock,event.target.value)}>{blockTypes.map(([kind,label])=><option key={kind} value={kind}>{label}</option>)}</select>}</div>
        <DocumentFormatTools disabled={formatDisabled} selection={selectedRange} active={formatActive} onCommand={(command,value)=>applyFormat(command,activeBlock,null,value)}>
          <div className={styles.formatGroup}><div className={styles.formatButtons}>
            <button type="button" title="Insert equation (Alt + =)" aria-label="Insert equation" aria-keyshortcuts="Alt+=" disabled={!editable}
              onMouseDown={event=>event.preventDefault()} onClick={()=>openEquation()}><Icon name="equation"/></button>
          </div></div>
        </DocumentFormatTools>
        <div className={styles.ribbonDocumentControls} aria-label="Document actions and status"><div className={styles.documentMeta}><span className={styles.syncStatus} data-state={!online||!collab.ready?'offline':unsaved?'saving':'saved'} role="status"><i/>{status}</span><span>Revision {current.revision}</span></div><div className={styles.people} aria-label="People in this document">{collab.people.slice(0,5).map(person=><button type="button" key={person.id} className={styles.avatar} title={`${person.name}${person.blockId?' · Go to their section':''}`} aria-label={`${person.name}${person.blockId?' · Go to their section':''}`} onClick={()=>person.blockId&&jump(person.blockId)}>{initials(person.name)}</button>)}{collab.people.length>5&&<span className={styles.avatar}>+{collab.people.length-5}</span>}<small>{collab.people.length?`${collab.people.length} here`:'Waiting for live connection'}</small></div><div className={`${styles.toolGroup} ${styles.reviewTools}`}><button type="button" className={styles.iconButton} title={unsaved?'Wait for changes to save before commenting':'Comment on selected text or active section'} aria-label="Add a review comment" disabled={readOnly||busy||unsaved||!blocks.length} onClick={()=>comment()}><Icon name="comment"/></button><button type="button" className={styles.reviewToggle} aria-pressed={sidebar} onClick={()=>{if(sidebar)setSidebar(false);else showTools(tab);}}><Icon name="outline"/>Review{comments.length>0&&<small>{comments.length}</small>}</button></div><div className={styles.headerActions}>{!readOnly&&<button type="button" className={styles.primary} aria-label="Share live document to library" disabled={busy} onClick={sharing}><Icon name="share"/><span className={styles.desktopLabel}>Share to library</span><span className={styles.mobileLabel}>Share</span></button>}<button type="button" className={styles.secondary} disabled={busy||unsaved} title={unsaved?'Wait until changes are saved':'Download or print a copy'} popoverTarget={exportId}><Icon name="download"/>Export<Icon name="down"/></button><div id={exportId} ref={exportMenu} popover="auto" className={styles.exportMenu} onToggle={event=>{if((event.newState||event.nativeEvent?.newState)==='open'){const r=event.target.previousElementSibling.getBoundingClientRect();exportMenu.current.style.left=Math.max(8,Math.min(r.right-225,innerWidth-233))+'px';exportMenu.current.style.top=Math.max(8,Math.min(r.bottom+6,innerHeight-130))+'px';}}}><button type="button" onClick={download}><Icon name="document"/><span>Word document<small>Download .docx</small></span></button><button type="button" onClick={print}><Icon name="print"/><span>Print / Save PDF</span></button></div>{!readOnly&&<button type="button" className={styles.iconButton} aria-label="Rename document or change topic" title="Document details" onClick={()=>{setError('');setDialog({type:'metadata',title:current.title,topic:current.topic,revision:current.revision});}}><Icon name="edit"/></button>}</div></div>
      </div>
      <div ref={formatMenu} popover="auto" className={styles.formatMenu}><DocumentFormatTools context disabled={formatDisabled} selection={selectedRange} active={formatActive} onCommand={(command,value)=>applyFormat(command,activeBlock,null,value)}/></div>
      <div className={styles.paper}><div className={styles.paperTitle}><h1>{current.title}</h1>{current.topic&&<p>{current.topic}</p>}</div>{blocks.map((block,index)=><DocumentBlock key={block.id} block={block} index={index} active={active===block.id} editable={editable} bind={collab.bind} onActivate={activate} onKind={collab.kind} onDuplicate={duplicate} onRemove={row=>{if(!row.text||window.confirm('Remove this section for everyone? You can undo your change.'))collab.remove(row.id);}} onComment={comment} onSelection={rememberSelection} onContext={contextFormat} onFormat={applyFormat} onEquation={openEquation} onTableChange={collab.setText} people={collab.people.filter(p=>p.id!==room.userId&&p.blockId===block.id)} comments={comments.filter(c=>c.blockId===block.id).length}/>)}{!blocks.length&&<p className={styles.blankPage}>Insert a section to start writing.</p>}{!readOnly&&<button type="button" className={styles.addSection} disabled={!editable} onClick={()=>add('paragraph')}><Icon name="plus"/>Add a section</button>}</div><footer className={styles.editorFooter}><span>{words.toLocaleString()} word{words===1?'':'s'} · {blocks.length} section{blocks.length===1?'':'s'}</span><span>{readOnly?'Read only':'Edits save automatically'}</span></footer></div>
      {sidebar&&<div className={styles.reviewSlot} ref={review}><DocumentReview tab={tab} onTab={setTab} filter={commentFilter} onFilter={setCommentFilter} document={current} blocks={blocks} room={room} busy={busy||unsaved} readOnly={readOnly} canRestore={canRestore} onComment={comment} onResolve={thread=>action(()=>api(`${endpoint}/comments/${thread.id}`,{method:'PATCH',body:{resolved:!thread.resolved}}))} onCheckpoint={()=>setDialog({type:'checkpoint',name:''})} onPreview={previewCheckpoint} onJump={jump} onClose={()=>setSidebar(false)}/></div>}</div>
    </>}
    {error&&!dialog&&<div className={styles.error} role="alert">{error}<button type="button" className={styles.textButton} disabled={busy} onClick={()=>{setError('');if(id)pollNow.current?.();else loadList();}}>Retry</button></div>}
    {notice&&<div className={styles.notice} role="status"><span>{notice}</span><button type="button" className={styles.iconButton} aria-label="Dismiss document notice" onClick={()=>setNotice('')}><Icon name="close"/></button></div>}
    {equation&&current&&equation.documentId===id&&<EquationEditor initial={equation.initial} onClose={()=>finishEquation()} onApply={finishEquation}/>}
    {dialog&&<Modal title={{create:'Create a document',metadata:'Document details',checkpoint:'Save a checkpoint',comment:dialog.parentId?'Reply to comment':'Review comment',share:'Share live document to library',version:'Checkpoint preview'}[dialog.type]} busy={busy} focusField={dialog.type!=='version'} onClose={closeDialog}>
      {dialog.type==='version'?<div className={styles.versionPreview}><p className={styles.sideNote}>{dialog.snapshot.name} · {new Date(dialog.snapshot.createdAt).toLocaleString()}</p><h3>{dialog.snapshot.title}</h3>{dialog.snapshot.topic&&<p>{dialog.snapshot.topic}</p>}<div className={styles.versionContent}>{dialog.snapshot.blocks.map(b=><RenderBlock block={b} key={b.id}/>)}</div>{error&&<p className={styles.error} role="alert">{error}</p>}<div className={styles.formActions}><button type="button" className={styles.secondary} onClick={()=>setDialog(null)}>Close preview</button>{canRestore&&!readOnly&&<button type="button" className={styles.primary} disabled={busy||unsaved||!collab.ready} onClick={()=>restore(dialog.snapshot)}><Icon name="history"/>Restore checkpoint</button>}</div></div>
      :<form className={styles.form} onSubmit={submit}>
        {['create','metadata'].includes(dialog.type)&&<><label>Document title<input autoComplete="off" required maxLength={150} value={dialog.title} onChange={event=>setDialog({...dialog,title:event.target.value})} placeholder="e.g. Semester project proposal"/></label><label>Topic <small>Optional</small><input maxLength={100} value={dialog.topic} onChange={event=>setDialog({...dialog,topic:event.target.value})} placeholder="A short description for your team"/></label></>}
        {dialog.type==='create'&&<fieldset className={styles.templates}><legend>Start with</legend>{templates.map(([value,label,description])=><label key={value} data-selected={dialog.template===value}><input type="radio" name="template" value={value} checked={dialog.template===value} onChange={()=>setDialog({...dialog,template:value})}/><Icon/><span><strong>{label}</strong><small>{description}</small></span>{dialog.template===value&&<Icon name="check"/>}</label>)}</fieldset>}
        {dialog.type==='checkpoint'&&<><p className={styles.sideNote}>Save a named copy of the current document. Your team can preview or restore it from History.</p><label>Checkpoint name<input required maxLength={100} value={dialog.name} onChange={event=>setDialog({...dialog,name:event.target.value})} placeholder="e.g. Ready for supervisor review"/></label></>}
        {dialog.type==='comment'&&<>{dialog.quote&&<blockquote className={styles.quote}>{dialog.quote}</blockquote>}<label>{dialog.parentId?'Reply':'Comment'}<textarea rows={4} required maxLength={3000} value={dialog.body} onChange={event=>setDialog({...dialog,body:event.target.value})} placeholder="Share feedback or ask a question…"/></label><p className={styles.sideNote}>Visible to members of this room.</p></>}
        {dialog.type==='share'&&<><div className={styles.sharePreview}><span className={styles.fileIcon}><Icon/></span><div><strong>{current.title}</strong><small>Live document · opens the latest version</small></div></div><p className={styles.sideNote}>Members open the same shared document from the library. Access stays limited to this room, and the room’s approval settings still apply.</p><label>Library folder<select value={dialog.folderId} disabled={!folders} onChange={event=>setDialog({...dialog,folderId:event.target.value})}><option value="">Library root</option>{folders?.map(row=><option key={row.id} value={row.id}>{row.name}</option>)}</select></label>{folders===null&&!error&&<p role="status">Loading folders…</p>}</>}
        {error&&<p className={styles.error} role="alert">{error}</p>}
        <div className={styles.formActions}><button type="button" className={styles.secondary} disabled={busy} onClick={closeDialog}>Cancel</button><button type="submit" className={styles.primary} disabled={busy||dialog.type==='share'&&!folders}>{busy?'Saving…':({create:'Create document',metadata:'Save details',checkpoint:'Save checkpoint',comment:dialog.parentId?'Send reply':'Post comment',share:'Add to library'})[dialog.type]}</button></div>
      </form>}
    </Modal>}
  </section>;
}
