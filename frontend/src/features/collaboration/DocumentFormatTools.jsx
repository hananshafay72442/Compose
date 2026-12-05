import Icon from './DocumentIcon';
import styles from './Documents.module.css';
const groups=[
  ['Font',[['bold','Bold (Ctrl / ⌘ B)'],['italic','Italic (Ctrl / ⌘ I)'],['underline','Underline (Ctrl / ⌘ U)']]],
  ['Paragraph',[['list','Bulleted list'],['left','Align left'],['center','Align center'],['right','Align right'],['justify','Justify']]]
];
export default function DocumentFormatTools({disabled,selection,active,onCommand,context=false}){
  return <div className={context?styles.contextTools:styles.formatRibbon} role="group" aria-label="Text formatting">
    {groups.map(([name,commands])=><div className={styles.formatGroup} key={name}><div className={styles.formatButtons}>{commands.map(([command,label])=><button type="button" key={command} title={label} aria-label={label} aria-pressed={Boolean(active?.[command])} disabled={disabled||(['bold','italic','underline'].includes(command)&&!selection)} onMouseDown={event=>event.preventDefault()} onClick={()=>onCommand(command)}><Icon name={command}/>{context&&<span>{label.split(' (')[0]}</span>}</button>)}</div>{!context&&<span className={styles.formatLabel}>{name}</span>}</div>)}
  </div>;
}
