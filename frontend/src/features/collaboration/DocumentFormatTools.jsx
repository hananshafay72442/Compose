import Icon from './DocumentIcon';
import {fontSizes,validColor,validFontSize,highlightColors,validHighlight} from './documentFormatting';
import styles from './Documents.module.css';
const groups=[
  ['Font',[['bold','Bold (Ctrl / ⌘ B)'],['italic','Italic (Ctrl / ⌘ I)'],['underline','Underline (Ctrl / ⌘ U)']]],
  ['Paragraph',[['list','Bulleted list'],['left','Align left'],['center','Align center'],['right','Align right'],['justify','Justify']]]
];
const colors=[['#000000','Black'],['#ffffff','White'],['#595959','Gray'],['#a61b29','Dark red'],['#d32f2f','Red'],['#e65100','Orange'],['#a46d00','Gold'],['#f2c94c','Yellow'],['#23734f','Green'],['#008577','Teal'],['#2458c7','Blue'],['#123778','Navy'],['#6452eb','Violet'],['#8e24aa','Purple'],['#c2185b','Pink'],['#795548','Brown']];
function FontOptions({disabled,selection,active,onCommand}){
  const size=active?.fontSize, color=active?.color, highlight=active?.highlight;
  const unavailable=disabled||!selection;
  const sizes=validFontSize(size)&&!fontSizes.includes(size)?[...fontSizes,size].sort((a,b)=>a-b):fontSizes;
  const swatches=validColor(color)&&!colors.some(([code])=>code===color)?[...colors,[color,color]]:colors;
  return <div className={styles.fontOptions}>
    <label className={styles.fontChoice}><span>Size</span><select aria-label="Font size" title="Font size (pt)" disabled={unavailable} value={size==='mixed'?'mixed':size??'auto'} onChange={event=>onCommand('fontSize',event.target.value==='auto'?null:Number(event.target.value))}>
      {size==='mixed'&&<option value="mixed" disabled>Mixed</option>}<option value="auto">Default</option>{sizes.map(pt=><option key={pt} value={pt}>{pt} pt</option>)}
    </select></label>
    <label className={styles.fontChoice}><span className={styles.colorGlyph} aria-hidden="true" style={{borderBottomColor:validColor(color)?color:'currentColor'}}>A</span><select aria-label="Text color" title="Text color" disabled={unavailable} value={color==='mixed'?'mixed':color??'auto'} onChange={event=>onCommand('color',event.target.value==='auto'?null:event.target.value)}>
      {color==='mixed'&&<option value="mixed" disabled>Mixed</option>}<option value="auto">Automatic</option>{swatches.map(([code,name])=><option key={code} value={code}>{name}</option>)}
    </select></label>
    <label className={styles.fontChoice}><span className={styles.highlightGlyph} aria-hidden="true" style={{borderBottomColor:validHighlight(highlight)?highlight:'#ffff00'}}><svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="m5 11 8-8 4 4-8 8H5zM5 11l4 4M4 15l-1 2h5l1-2"/></svg></span><select aria-label="Text highlight color" title="Text highlight color" disabled={unavailable} value={highlight==='mixed'?'mixed':highlight??'none'} onChange={event=>onCommand('highlight',event.target.value==='none'?null:event.target.value)}>
      {highlight==='mixed'&&<option value="mixed" disabled>Mixed</option>}<option value="none">No highlight</option>{highlightColors.map(([code,name])=><option key={code} value={code}>{name}</option>)}
    </select></label>
  </div>;
}
export default function DocumentFormatTools({disabled,selection,active,onCommand,context=false,children}){
  return <div className={context?styles.contextTools:styles.formatRibbon} role="group" aria-label="Text formatting">
    {groups.map(([name,commands])=><div className={styles.formatGroup} key={name}><div className={styles.formatButtons}>{commands.map(([command,label])=><button type="button" key={command} title={label} aria-label={label} aria-pressed={Boolean(active?.[command])} disabled={disabled||(['bold','italic','underline'].includes(command)&&!selection)} onMouseDown={event=>event.preventDefault()} onClick={()=>onCommand(command)}><Icon name={command}/>{context&&<span>{label.split(' (')[0]}</span>}</button>)}{name==='Font'&&<FontOptions disabled={disabled} selection={selection} active={active} onCommand={onCommand}/>}</div>{!context&&<span className={styles.formatLabel}>{name}</span>}</div>)}
    {!context&&children}
  </div>;
}
