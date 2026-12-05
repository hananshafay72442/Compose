// Only text and three boolean marks are persisted; no user HTML is stored.
export const marks = ['bold','italic','underline'];
export const alignments = ['left','center','right','justify'];
export const richKind = kind => ['paragraph','heading','list'].includes(kind);
export function formattedRuns(block) {
  return block.runs?.length ? block.runs : [{text:block.text || ''}];
}
export function projectedRuns(text) {
  const runs = text.toDelta().map(part => {
    const run = {text:part.insert};
    for (const mark of marks) if (part.attributes?.[mark] === true) run[mark] = true;
    return run;
  });
  return runs.some(run => marks.some(mark => run[mark])) ? runs : undefined;
}
export function blockFormat(map) {
  const runs = projectedRuns(map.get('text')), align = map.get('align');
  return {...(runs ? {runs} : {}), ...(alignments.includes(align) && align !== 'left' ? {align} : {})};
}
export function canonicalBlock({id,kind,text,runs,align}) {
  return {id,kind,text,...(runs?.length ? {runs:runs.map(run=>({text:run.text,...Object.fromEntries(marks.filter(m=>run[m]===true).map(m=>[m,true]))}))} : {}),...(align && align !== 'left' ? {align} : {})};
}
export function seedText(text,source) {
  if (typeof source === 'string') { if(source)text.insert(0,source); return; }
  let offset=0;
  for (const run of formattedRuns(source || {})) {
    if(run.text){text.insert(offset,run.text,Object.fromEntries(marks.filter(m=>run[m]===true).map(m=>[m,true])));offset+=run.text.length;}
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
  return {fontWeight:run.bold?'700':undefined,fontStyle:run.italic?'italic':undefined,textDecoration:run.underline?'underline':undefined};
}
