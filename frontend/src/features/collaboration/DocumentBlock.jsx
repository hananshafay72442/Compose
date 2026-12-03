import { memo, useEffect, useId, useRef } from 'react';
import Icon from './DocumentIcon';
import styles from './Documents.module.css';
import {blockTypes} from './documentTypes';
function safeLink(value){try{const url=new URL(value.trim());return ['http:','https:'].includes(url.protocol)?url.href:null;}catch{return null;}}
export function RenderBlock({block}) {
  if(block.kind==='heading')return <h2>{block.text}</h2>;
  if(block.kind==='list')return <ul>{block.text.split('\n').filter(Boolean).map((text,i)=><li key={i}>{text}</li>)}</ul>;
  if(block.kind==='table')return <div className={styles.tableWrap}><table><tbody>{block.text.split('\n').map((row,i)=><tr key={i}>{row.split('|').map((cell,j)=>i===0?<th key={j}>{cell.trim()}</th>:<td key={j}>{cell.trim()}</td>)}</tr>)}</tbody></table></div>;
  if(block.kind==='link'){const url=safeLink(block.text);if(url)return <a href={url} target="_blank" rel="noopener noreferrer">{block.text}</a>;}
  return <p>{block.text}</p>;
}
const placeholders={paragraph:'Start writing…',heading:'Section heading',list:'One item per line…',table:'Column 1 | Column 2\nValue | Value',link:'https://…'};
const DocumentBlock=memo(function DocumentBlock({block,index,active,editable,bind,onActivate,onKind,onDuplicate,onRemove,onComment,people,comments}) {
  const field=useRef(null), menu=useRef(null), menuId=useId();
  useEffect(()=>{if(!active||!editable||!field.current)return;const cleanup=bind(block.id,field.current);field.current.focus({preventScroll:true});return cleanup;},[active,editable,bind,block.id,block.binding]);
  function comment(){const node=field.current;onComment(block.id,node?node.value.slice(node.selectionStart,node.selectionEnd).slice(0,500):'');}
  return <article id={`document-block-${block.id}`} className={styles.block} data-active={active} data-kind={block.kind} data-peer={people.length>0}>
    <div className={styles.blockGutter}><span>{String(index+1).padStart(2,'0')}</span>{comments>0&&<button type="button" title={`${comments} open comments`} aria-label={`Review ${comments} comments on section ${index+1}`} onClick={()=>onComment(block.id,null)}><Icon name="comment"/><small>{comments}</small></button>}</div>
    <div className={styles.blockBody}>
      {people.length>0&&<div className={styles.blockPeople}>{people.map(p=>p.name).join(', ')} {people.length===1?'is':'are'} here</div>}
      {active&&editable?<><label className={styles.blockLabel}>{blockTypes.find(([kind])=>kind===block.kind)?.[1]}<span>{block.kind==='table'?'Separate columns with | and rows with a new line.':block.kind==='list'?'One item per line.':'Changes are shared as you type.'}</span></label><textarea ref={field} data-document-input={block.id} aria-label={`Section ${index+1} content`} maxLength={12000} rows={block.kind==='heading'?1:3} spellCheck={block.kind!=='link'} placeholder={placeholders[block.kind]}/></>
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
