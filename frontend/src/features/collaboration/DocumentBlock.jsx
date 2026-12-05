import { memo, useEffect, useId, useRef } from 'react';
import {formattedRuns,splitLines,runStyle,richKind} from './documentFormatting';
import {selectedText} from './richDocumentText';
import Icon from './DocumentIcon';
import styles from './Documents.module.css';
import {blockTypes} from './documentTypes';
function safeLink(value){try{const url=new URL(value.trim());return ['http:','https:'].includes(url.protocol)?url.href:null;}catch{return null;}}
const renderRuns=runs=>runs.map((run,i)=><span key={i} style={runStyle(run)}>{run.text}</span>);
function splitLegacyTableRow(line){
  const cells=[];let cell='',escaped=false;
  for(const char of line){
    if(escaped){cell+=char;escaped=false;}
    else if(char==='\\\\')escaped=true;
    else if(char==='|'){cells.push(cell);cell='';}
    else cell+=char;
  }
  if(escaped)cell+='\\\\';
  cells.push(cell);
  return cells.map((value,index)=>{
    const withoutLeading=index>0&&value.startsWith(' ')?value.slice(1):value;
    return index<cells.length-1&&withoutLeading.endsWith(' ')
      ?withoutLeading.slice(0,-1)
      :withoutLeading;
  });
}
export function parseTable(value){
  const source=String(value||'');
  try{
    const parsed=JSON.parse(source);
    if(parsed?.type==='compose-table'&&parsed.version===1&&Array.isArray(parsed.rows)){
      const width=Math.max(1,...parsed.rows.map(row=>Array.isArray(row)?row.length:0));
      return parsed.rows.map(row=>Array.from({length:width},(_,i)=>String(row?.[i]??'')));
    }
  }catch{}
  const normalized=source.replace(/(?<!\\\\)\\\\n/g,'\\n');
  const parsed=normalized.split(/\\r?\\n/).map(splitLegacyTableRow);
  const width=Math.max(2,...parsed.map(row=>row.length));
  return parsed.map(row=>Array.from({length:width},(_,i)=>row[i]??''));
}
function serializeTable(rows){
  return JSON.stringify({type:'compose-table',version:1,rows});
}
export function RenderBlock({block}) {
  const style={textAlign:block.align||'left'};
  if(block.kind==='heading')return <h2 style={style}>{renderRuns(formattedRuns(block))}</h2>;
  if(block.kind==='list')return <ul style={style}>{splitLines(block).filter(line=>line.length).map((line,i)=><li key={i}>{renderRuns(line)}</li>)}</ul>;
  if(block.kind==='table')return <div className={styles.tableWrap}><table><tbody>{parseTable(block.text).map((row,i)=><tr key={i}>{row.map((cell,j)=>i===0?<th key={j}>{cell}</th>:<td key={j}>{cell}</td>)}</tr>)}</tbody></table></div>;
  if(block.kind==='link'){const url=safeLink(block.text);if(url)return <a href={url} target="_blank" rel="noopener noreferrer">{block.text}</a>;}
  return <p style={style}>{renderRuns(formattedRuns(block))}</p>;
}
function TableEditor({block,field}) {
  const rows=parseTable(block.text);
  const activeCell=useRef({row:0,col:0});
  function commit(next){
    if(!field.current)return;
    field.current.value=serializeTable(next);
    field.current.dispatchEvent(new Event('input',{bubbles:true}));
  }
  function updateCell(r,c,value){
    activeCell.current={row:r,col:c};
    const next=rows.map(row=>[...row]);
    next[r][c]=value;
    commit(next);
  }
  function addRow(){
    const at=Math.min(activeCell.current.row,rows.length-1);
    const next=rows.map(row=>[...row]);
    next.splice(at+1,0,Array(rows[0]?.length||2).fill(''));
    activeCell.current={row:at+1,col:Math.min(activeCell.current.col,next[0].length-1)};
    commit(next);
  }
  function removeRow(){
    if(rows.length<=1)return;
    const at=Math.min(activeCell.current.row,rows.length-1);
    const next=rows.map(row=>[...row]);
    next.splice(at,1);
    activeCell.current={row:Math.min(at,next.length-1),col:Math.min(activeCell.current.col,next[0].length-1)};
    commit(next);
  }
  function addColumn(){
    const at=Math.min(activeCell.current.col,rows[0].length-1);
    const next=rows.map(row=>[...row]);
    next.forEach(row=>row.splice(at+1,0,''));
    activeCell.current={row:Math.min(activeCell.current.row,next.length-1),col:at+1};
    commit(next);
  }
  function removeColumn(){
    if((rows[0]?.length||0)<=1)return;
    const at=Math.min(activeCell.current.col,rows[0].length-1);
    const next=rows.map(row=>[...row]);
    next.forEach(row=>row.splice(at,1));
    activeCell.current={row:Math.min(activeCell.current.row,next.length-1),col:Math.min(at,next[0].length-1)};
    commit(next);
  }
  return <div className={styles.tableEditor}>
    <div className={styles.tableTools}>
      <span>Table structure</span>
      <div className={styles.tableToolGroup} aria-label="Add rows and columns">
        <button type="button" onClick={addRow} title="Insert a row below the selected row">＋ Row</button>
        <button type="button" onClick={addColumn} title="Insert a column after the selected column">＋ Column</button>
      </div>
      <div className={styles.tableToolGroup} aria-label="Remove rows and columns">
        <button type="button" onClick={removeRow} disabled={rows.length<=1} title="Remove the selected row">− Row</button>
        <button type="button" onClick={removeColumn} disabled={(rows[0]?.length||0)<=1} title="Remove the selected column">− Column</button>
      </div>
      <small className={styles.tableHint}>Select a cell first to choose where changes apply</small>
    </div>
    <div className={styles.tableWrap}><table><thead><tr>{rows[0].map((cell,index)=><th key={index}><input aria-label={\`Column \${index+1} heading\`} value={cell} onFocus={()=>{activeCell.current={row:0,col:index};}} onChange={event=>updateCell(0,index,event.target.value)} placeholder={\`Column \${index+1}\`}/></th>)}</tr></thead><tbody>{rows.slice(1).map((row,r)=><tr key={r}>{row.map((cell,col)=><td key={col}><input aria-label={\`Row \${r+1}, column \${col+1}\`} value={cell} onFocus={()=>{activeCell.current={row:r+1,col};}} onChange={event=>updateCell(r+1,col,event.target.value)} placeholder="Enter value"/></td>)}</tr>)}</tbody></table></div>
    <textarea ref={field} className={styles.tableSyncField} tabIndex={-1} aria-hidden="true" rows={1}/>
  </div>;
}
const placeholders={paragraph:'Start writing…',heading:'Section heading',list:'One item per line…',table:'Column 1 | Column 2\nValue | Value',link:'https://…'};
const DocumentBlock=memo(function DocumentBlock({block,index,active,editable,bind,onActivate,onKind,onDuplicate,onRemove,onComment,onSelection,onContext,onFormat,people,comments}) {
  const field=useRef(null), menu=useRef(null), menuId=useId();
  const rich=richKind(block.kind);
  useEffect(()=>{if(!active||!editable||!field.current)return;const node=field.current,cleanup=bind(block.id,node);if(block.kind!=='table')node.focus({preventScroll:true});return cleanup;},[active,editable,bind,block.id,block.binding,rich,block.kind]);
  useEffect(()=>{if(!active||!editable||!rich)return;const doc=field.current?.ownerDocument;if(!doc)return;const listener=()=>onSelection(block.id,field.current);doc.addEventListener('selectionchange',listener);return()=>doc.removeEventListener('selectionchange',listener);},[active,editable,rich,block.id,onSelection]);
  function comment(){onComment(block.id,selectedText(field.current).slice(0,500));}
  return <article id={`document-block-${block.id}`} className={styles.block} data-active={active} data-kind={block.kind} data-peer={people.length>0}>
    <div className={styles.blockGutter}><span>{String(index+1).padStart(2,'0')}</span>{comments>0&&<button type="button" title={`${comments} open comments`} aria-label={`Review ${comments} comments on section ${index+1}`} onClick={()=>onComment(block.id,null)}><Icon name="comment"/><small>{comments}</small></button>}</div>
    <div className={styles.blockBody}>
      {people.length>0&&<div className={styles.blockPeople}>{people.map(p=>p.name).join(', ')} {people.length===1?'is':'are'} here</div>}
      {active&&editable?<><label className={styles.blockLabel}>{blockTypes.find(([kind])=>kind===block.kind)?.[1]}<span>{block.kind==='table'?'Edit cells directly and add or remove rows and columns.':block.kind==='list'?'One item per line.':'Changes are shared as you type.'}</span></label>{block.kind==='table'?<TableEditor block={block} field={field}/>:rich?<div ref={field} className={styles.richInput} data-document-input={block.id} data-placeholder={placeholders[block.kind]} data-empty="true" data-list={block.kind==='list'} style={{textAlign:block.align||'left'}} contentEditable="plaintext-only" suppressContentEditableWarning role="textbox" aria-multiline="true" aria-label={`Section ${index+1} content`} spellCheck onContextMenu={event=>onContext(event,block.id,field.current)} onKeyDown={event=>{if((event.ctrlKey||event.metaKey)&&!event.altKey&&!event.isComposing){const cmd={b:'bold',i:'italic',u:'underline'}[event.key.toLowerCase()];if(cmd){event.preventDefault();onFormat(cmd,block.id,field.current);}}}}/>:<textarea ref={field} data-document-input={block.id} aria-label={`Section ${index+1} content`} maxLength={12000} rows={3} spellCheck={block.kind!=='link'} placeholder={placeholders[block.kind]}/>} </>
      :<div className={styles.blockPreview} tabIndex={editable?0:undefined} role={editable?'button':undefined} aria-label={editable?`Edit section ${index+1}`:undefined} onClick={()=>editable&&onActivate(block.id)} onKeyDown={event=>{if(editable&&event.target===event.currentTarget&&['Enter',' '].includes(event.key)){event.preventDefault();onActivate(block.id);}}}>{block.text?<RenderBlock block={block}/>:<p className={styles.placeholder}>{editable?placeholders[block.kind]:'Empty section'}</p>}</div>}
    </div>
    {editable&&<div className={styles.blockActions}>
      <button type="button" className={styles.iconButton} aria-label={`Comment on section ${index+1}`} title="Comment on selected text or section" onClick={comment}><Icon name="comment"/></button>
      <button type="button" className={styles.iconButton} aria-label={`More options for section ${index+1}`} title="Section options" popoverTarget={menuId}><Icon name="more"/></button>
      <div id={menuId} ref={menu} popover="auto" className={styles.blockMenu} onToggle={event=>{if((event.newState||event.nativeEvent?.newState)==='open'){const rect=event.target.previousElementSibling.getBoundingClientRect();menu.current.style.left=Math.max(8,Math.min(rect.right-200,innerWidth-208))+'px';menu.current.style.top=Math.max(8,Math.min(rect.bottom+6,innerHeight-300))+'px';}}}>
        <label>Section type<select value={block.kind} onChange={event=>{onKind(block.id,event.target.value);menu.current.hidePopover();}}>{blockTypes.map(([kind,label])=><option key={kind} value={kind}>{label}</option>)}</select></label>
        <button type="button" onClick={()=>{menu.current.hidePopover();onDuplicate(block);}}><Icon name="copy"/>Duplicate section</button>
        <button type="button" className={styles.danger} onClick={()=>{menu.current.hidePopover();onRemove(block);}}><Icon name="trash"/>Remove section</button>
      </div>
    </div>}
  </article>;
});
export default DocumentBlock;
