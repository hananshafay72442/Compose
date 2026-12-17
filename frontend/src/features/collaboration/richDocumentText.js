import {applyTextChange,mapPoint} from './documentText.js';
import {formattedRuns,projectedRuns,runStyle,splitLines} from './documentFormatting.js';

import {copyEquation,fieldText,selectionOffsets,setOffsets} from '../equations/editorDom.js';
import {equationRuns,pastedText} from '../equations/equationText.js';
import {paintEquation} from '../equations/math.js';
export {selectionOffsets,setOffsets,selectedText} from '../equations/editorDom.js';

export function appendRuns(parent,runs) {
  const pending=[];
  for(const run of equationRuns(runs)){
    const span=parent.ownerDocument.createElement('span');
    Object.assign(span.style,runStyle(run));
    if(run.equation) pending.push(paintEquation(span,run.equation));
    else span.textContent=run.text;
    parent.append(span);
  }
  return pending;
}
export function bindRichText(field,text,doc,origin,undo) {
  let previous=text.toString(),composing=false,remote=[],local=false;
  const paint=range=>{
    field.replaceChildren();
    const block={text:text.toString(),runs:projectedRuns(text)};
    if(field.dataset.list==='true'&&text.length){
      splitLines(block).forEach((line,i)=>{
        if(i)field.append(field.ownerDocument.createTextNode('\n'));
        const wrapper=field.ownerDocument.createElement('span');wrapper.dataset.bulletLine='true';
        appendRuns(wrapper,line);field.append(wrapper);
      });
    }else appendRuns(field,formattedRuns(block));
    if(block.text.endsWith('\n'))field.append(field.ownerDocument.createElement('br'));
    field.dataset.empty=String(text.length===0);
    if(range && field===field.ownerDocument.activeElement)setOffsets(field,range.start,range.end);
  };
  paint();
  function observe(event) {
    if(local)return;
    if(composing){remote.push(event.delta);return;}
    const selection=selectionOffsets(field);
    const mapped=selection&&{start:mapPoint(selection.start,event.delta),end:Math.max(mapPoint(selection.start,event.delta),mapPoint(selection.end,event.delta,selection.start===selection.end?1:-1))};
    previous=text.toString();paint(mapped);
  }
  function commit() {
    if(composing)return;
    const selection=selectionOffsets(field),next=fieldText(field);
    if(next.length>12000){previous=text.toString();paint(selection);remote=[];return;}
    local=true;let caret;
    try{doc.transact(()=>{caret=applyTextChange(text,previous,next,remote);},origin);}finally{local=false;}
    previous=text.toString();paint(remote.length?{start:caret,end:caret}:selection);remote=[];
  }
  function insert(value){
    const range=selectionOffsets(field);if(!range||composing)return;
    const {start,end}=range;
    value=value.replace(/\r\n?/g,'\n').slice(0,Math.max(0,12000-(text.length-(end-start))));
    local=true;try{doc.transact(()=>{if(end>start)text.delete(start,end-start);if(value)text.insert(start,value);},origin);}finally{local=false;}
    previous=text.toString();paint({start:start+value.length,end:start+value.length});
  }
  function before(event){
    if(event.isComposing)return;
    if(['insertParagraph','insertLineBreak'].includes(event.inputType)){event.preventDefault();insert('\n');}
    else if(event.inputType==='historyUndo'||event.inputType==='historyRedo'){event.preventDefault();event.inputType==='historyUndo'?undo.undo():undo.redo();}
    else if(event.inputType?.startsWith('format')||event.inputType==='insertFromDrop'||event.inputType==='insertFromPaste'){event.preventDefault();}
  }
  const paste=event=>{event.preventDefault();insert(pastedText(event.clipboardData.getData('text/plain')));};
  const drop=event=>event.preventDefault();
  const begin=()=>{composing=true;remote=[];};
  const finish=()=>{composing=false;commit();};
  function keyboard(event){
    if(!event.isComposing&&(event.ctrlKey||event.metaKey)&&!event.altKey){
      const key=event.key.toLowerCase();
      if(key==='z'||key==='y'){event.preventDefault();key==='y'||event.shiftKey?undo.redo():undo.undo();}
    }
  }
  function copy(event){if(copyEquation(event,field)&&event.type==='cut')insert('');}
  const handlers={copy,cut:copy,beforeinput:before,input:commit,paste,drop,compositionstart:begin,compositionend:finish,keydown:keyboard};
  text.observe(observe);Object.entries(handlers).forEach(([name,fn])=>field.addEventListener(name,fn));
  return ()=>{if(composing)finish();text.unobserve(observe);Object.entries(handlers).forEach(([name,fn])=>field.removeEventListener(name,fn));};
}
