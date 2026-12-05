// Persist typed formatting attributes, never user HTML.
export const marks = ['bold','italic','underline'];
export const valueMarks = ['fontSize','color','highlight'];
export const highlightColors = [['#ffff00','Yellow'],['#00ff00','Green'],['#00ffff','Cyan'],['#ff00ff','Pink'],['#ff0000','Red'],['#c0c0c0','Light gray']];
export const validHighlight = value => highlightColors.some(([code])=>code===value);
export const fontSizes = [8,9,10,11,12,14,16,18,20,22,24,26,28,32,36,40,48,56,64,72];
export const validFontSize = value => Number.isInteger(value) && value>=8 && value<=72;
export const validColor = value => typeof value==='string' && /^#[0-9a-f]{6}$/.test(value);
export function validMark(key,value) {
  return marks.includes(key)?value===true:key==='fontSize'?validFontSize(value):key==='color'?validColor(value):key==='highlight'?validHighlight(value):false;
}
export function attributes(value={}) {
  return Object.fromEntries([...marks,...valueMarks].filter(key=>validMark(key,value[key])).map(key=>[key,value[key]]));
}
export function selectionValue(runs,start,end,key) {
  let offset=0,found=false,value;
  if(end<=start)return undefined;
  for(const run of runs){const next=offset+run.text.length;if(start<next&&end>offset){const current=run[key];if(found&&current!==value)return 'mixed';value=current;found=true;}offset=next;}
  return value;
}
export const alignments = ['left','center','right','justify'];
export const richKind = kind => ['paragraph','heading','list'].includes(kind);
export function formattedRuns(block) {
  return block.runs?.length ? block.runs : [{text:block.text || ''}];
}
export function projectedRuns(text) {
  const runs = text.toDelta().map(part => {
    return {text:part.insert,...attributes(part.attributes)};
  });
  return runs.some(run => Object.keys(attributes(run)).length) ? runs : undefined;
}
export function blockFormat(map) {
  const runs = projectedRuns(map.get('text')), align = map.get('align');
  return {...(runs ? {runs} : {}), ...(alignments.includes(align) && align !== 'left' ? {align} : {})};
}
export function canonicalBlock({id,kind,text,runs,align}) {
  return {id,kind,text,...(runs?.length ? {runs:runs.map(run=>({text:run.text,...attributes(run)}))} : {}),...(align && align !== 'left' ? {align} : {})};
}
export function seedText(text,source) {
  if (typeof source === 'string') { if(source)text.insert(0,source); return; }
  let offset=0;
  for (const run of formattedRuns(source || {})) {
    if(run.text){text.insert(offset,run.text,attributes(run));offset+=run.text.length;}
  }
}
export function splitLines(block) {
  const lines=[[]];
  for(const run of formattedRuns(block)){
    const parts=run.text.split('\n');
    parts.forEach((part,i)=>{if(i)lines.push([]);if(part)lines.at(-1).push({...run,text:part});});
  }
  return lines;
}
export function markActive(runs,start,end,mark) {
  if(start===end)return false;
  let offset=0,found=false;
  for(const run of runs){const next=offset+run.text.length;if(start<next&&end>offset){found=true;if(!run[mark])return false;}offset=next;}
  return found;
}
export function runStyle(run) {
  return {fontWeight:run.bold?'700':undefined,fontStyle:run.italic?'italic':undefined,textDecoration:run.underline?'underline':undefined,fontSize:validFontSize(run.fontSize)?run.fontSize+'pt':undefined,color:validColor(run.color)?run.color:validHighlight(run.highlight)?'#20242e':undefined,backgroundColor:validHighlight(run.highlight)?run.highlight:undefined};
}
