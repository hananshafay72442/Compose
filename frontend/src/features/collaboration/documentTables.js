function splitLegacyTableRow(line){
  const cells=[];let cell='',escaped=false;
  for(const char of line){
    if(escaped){cell+=char;escaped=false;}
    else if(char==='\\')escaped=true;
    else if(char==='|'){cells.push(cell);cell='';}
    else cell+=char;
  }
  if(escaped)cell+='\\';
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
    if(parsed?.type==='compose-table'&&parsed.version===1&&Array.isArray(parsed.rows)&&parsed.rows.length){
      const width=Math.max(1,...parsed.rows.map(row=>Array.isArray(row)?row.length:0));
      return parsed.rows.map(row=>Array.from({length:width},(_,i)=>String(row?.[i]??'')));
    }
  }catch{}
  const normalized=source.replace(/(?<!\\)\\n/g,'\n');
  const parsed=normalized.split(/\r?\n/).map(splitLegacyTableRow);
  const width=Math.max(2,...parsed.map(row=>row.length));
  return parsed.map(row=>Array.from({length:width},(_,i)=>row[i]??''));
}
export function serializeTable(rows){
  return JSON.stringify({type:'compose-table',version:1,rows});
}
