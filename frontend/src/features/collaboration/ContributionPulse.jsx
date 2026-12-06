import {useEffect,useState,useCallback} from 'react';
import {Link,useSearchParams} from 'react-router';
import GitHubAppConnect from './GitHubAppConnect';
import {api} from '../../api';
import styles from './Collaboration.module.css';
import Icon from './DocumentIcon';

const kinds=[['all','All types'],['resource','Resources'],['task','Completed tasks'],['document','Document sessions'],['board','Whiteboard sessions'],['visual-board','Visual Board sessions'],['video-note','Video notes'],['commit','GitHub commits']];
export default function ContributionPulse({room,members}){
    const [period,setPeriod]=useState(()=>typeof window!=='undefined'&&window.matchMedia('(max-width: 650px)').matches?'90':'365'),[periodManuallySet,setPeriodManuallySet]=useState(false),[member,setMember]=useState(''),[kind,setKind]=useState('all'),[data,setData]=useState(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[selected,setSelected]=useState('');
    const [params,setParams]=useSearchParams();
    const [appDialog,setAppDialog]=useState(false),[appResult,setAppResult]=useState('');
    const root='/room/'+encodeURIComponent(room.token)+'/pulse';
    useEffect(()=>{
        const media=window.matchMedia('(max-width: 650px)');
        const syncDefaultPeriod=()=>{if(!periodManuallySet)setPeriod(media.matches?'90':'365');};
        media.addEventListener('change',syncDefaultPeriod);
        return()=>media.removeEventListener('change',syncDefaultPeriod);
    },[periodManuallySet]);

    useEffect(()=>{const value=params.get('githubApp');if(!value)return;setAppResult(value);setAppDialog(true);const next=new URLSearchParams(params);next.delete('githubApp');setParams(next,{replace:true});},[params,setParams]);
    const path=root+'?'+new URLSearchParams({days:period,member,kind});
    const load=useCallback(async signal=>{try{const r=await api(path,{signal});if(!signal?.aborted){setData(r);setError('');}}catch(e){if(!signal?.aborted)setError(e.message);}},[path]);
    useEffect(()=>{const c=new AbortController();setData(null);setSelected('');load(c.signal);const timer=setInterval(()=>{if(!document.hidden)load(c.signal);},30000);return()=>{c.abort();clearInterval(timer);};},[load]);
    async function more(){setBusy(true);try{const r=await api(path+'&offset='+data.nextOffset);setData(old=>({...r,items:[...old.items,...r.items]}));}catch(e){setError(e.message);}finally{setBusy(false);}}
    const max=Math.max(1,...(data?.days.map(d=>d.count)||[]));
    const selectedCount=data?.days.find(d=>d.date===selected)?.count;
    const selectedDateLabel=selected?new Date(selected+'T12:00:00Z').toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'}):'';
    const visibleItems=data?.items.filter(item=>!selected||item.date===selected)||[];
    const weekTotal=data?.days.slice(-7).reduce((sum,day)=>sum+day.count,0)||0;
    const kindIcons={resource:'document',task:'check',document:'document',board:'edit','visual-board':'link','video-note':'comment',commit:'history'};
    const calendarDays=data?.days||[];
    const calendarOffset=calendarDays.length?new Date(calendarDays[0].date+'T12:00:00Z').getUTCDay():0;
    const calendarWeekCount=calendarDays.length?Math.ceil((calendarDays.length+calendarOffset)/7):0;
    const calendarSlots=Array.from({length:calendarWeekCount*7},(_,index)=>{
        const dayIndex=index-calendarOffset;
        return dayIndex>=0&&dayIndex<calendarDays.length?calendarDays[dayIndex]:null;
    });
    const calendarMonths=[];
    calendarDays.forEach((day,index)=>{
        const date=new Date(day.date+'T12:00:00Z');
        const week=Math.floor((index+calendarOffset)/7);
        if(index===0||date.getUTCDate()===1){
            if(!calendarMonths.some(month=>month.week===week)){
                calendarMonths.push({week,label:date.toLocaleDateString(undefined,{month:'short',timeZone:'UTC'})});
            }
        }
    });
    return <section className={styles.page}><header className={styles.header}><h1>Contribution Pulse</h1><details className={styles.options}><summary aria-label="Contribution options" title="Contribution options"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/></svg></summary><div className={styles.optionsPanel}><div className={styles.filters}><label>Member<select value={member} onChange={e=>setMember(e.target.value)}><option value="">All members</option>{members.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label><label>Period<select value={period} onChange={e=>{setPeriodManuallySet(true);setPeriod(e.target.value);}}><option value="30">30 days</option><option value="90">90 days</option><option value="365">365 days</option></select></label><label>Contribution type<select value={kind} onChange={e=>setKind(e.target.value)}>{kinds.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label></div><section className={styles.repoStrip} aria-label="GitHub repository"><div className={styles.repoHeading}><strong>GitHub repository</strong><small>{data?.githubConnection==="app"?"Connected through GitHub App":"Verified room members only · Link your identity in Settings"}</small></div><div className={styles.repoDetails}>{data?.repository?<a className={styles.repoStatus} href={"https://github.com/"+data.repository} target="_blank" rel="noreferrer">{data.repository}</a>:<span className={styles.repoStatus}>Not connected</span>}{data?.canManage&&data.githubAppEnabled&&<button className={styles.githubConnect} onClick={()=>{setAppResult("");setAppDialog(true);}}>{data.githubConnection==="app"?"Manage connection":"Connect repository"}</button>}</div></section></div></details></header>
        {error&&<p className={styles.error} role="alert">{error} <button onClick={()=>load()}>Retry</button></p>}
        {!data&&!error&&<p data-startup-pending="true" role="status">Loading contributions…</p>}
        {data&&<><div className={styles.stats}>{[['Contributions',data.total,'In selected period','history'],['Current streak',data.current+' days','Consecutive active days','check'],['Longest streak',data.longest+' days','Personal best for filters','outline'],['Last 7 days',weekTotal,'Recent activity','document']].map(([label,value,hint,icon])=><div className={styles.statCard} key={label}><div><small>{label}</small><Icon name={icon}/></div><strong>{value}</strong><small>{hint}</small></div>)}</div>
            <section className={styles.heatPanel}><div className={styles.panelHead}><div className={styles.calendarHeading}><h2>Activity calendar</h2><small>Room timezone: {data.timezone} · Streaks include all recorded days for your filters.</small></div><div className={styles.calendarSummary} aria-live="polite"><svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M2.5 13.5V2.5M2.5 13.5h11M5 10l2.1-2.7 2.1 1.6 3-4.2" /></svg><strong>{selected?(selectedCount??0):data.total}</strong><span>{selected?'on '+selectedDateLabel:'contributions'}</span>{selected&&<button className={styles.clearDate} type="button" aria-label="Clear selected date" title="Clear selected date" onClick={()=>setSelected('')}><svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="m4 4 8 8M12 4l-8 8"/></svg></button>}</div></div><div className={styles.heatScroll} data-period={period}><div className={styles.calendarShell}>
                <div className={styles.weekdayLabels} aria-hidden="true"><span className={styles.weekdaySpacer}/>{['','Mon','','Wed','','Fri',''].map((label,index)=><span key={index}>{label}</span>)}</div>
                <div className={styles.calendarContent}>
                    <div className={styles.monthLabels} style={calendarWeekCount?{gridTemplateColumns:'repeat('+calendarWeekCount+', var(--calendar-cell-size))'}:undefined}>{calendarMonths.map(month=><span key={month.week} style={{gridColumn:month.week+1}}>{month.label}</span>)}</div>
                    <div className={styles.heat}>{calendarSlots.map((day,index)=>day?<button key={day.date} aria-label={day.date+': '+day.count+' contributions'} title={day.date+': '+day.count} aria-pressed={selected===day.date} data-level={day.count?Math.max(1,Math.ceil(day.count/max*4)):0} onClick={()=>setSelected(day.date===selected?'':day.date)}/>:<span key={'blank'+index} className={styles.heatSpacer} aria-hidden="true"/>)}</div>
                </div>
            </div></div>
            <div className={styles.calendarFooter}><div className={styles.heatLegend} aria-label="Activity intensity from less to more"><span>Less</span>{[0,1,2,3,4].map(level=><i key={level} data-level={level}/>)}<span>More</span></div></div></section>
            <details className={styles.historyPanel}><summary className={styles.historySummary}><span>Contribution history</span><small>{visibleItems.length} loaded {visibleItems.length===1?'entry':'entries'}</small></summary><div className={styles.historyContent}>
            {!visibleItems.length&&<p className={styles.emptyHistory}>{selected&&selectedCount?'No entries for this date in the loaded page. Load more to see earlier activity.':'No qualifying contributions in this view.'}</p>}
            <div className={styles.historyList}>{visibleItems.map(item=><article key={item.id} className={styles.historyRow}><span className={styles.activityIcon}><Icon name={kindIcons[item.kind]}/></span><div className={styles.historyTitle}><strong>{item.source?.url?(item.kind==='commit'?<a href={item.source.url} target="_blank" rel="noreferrer">{item.title}</a>:<Link to={item.source.url}>{item.title}</Link>):item.title}</strong><small>{item.name}{!item.source?' · Original source unavailable':''}</small></div><span className={styles.kindTag}>{kinds.find(k=>k[0]===item.kind)?.[1]}</span><time dateTime={item.at} title={new Date(item.at).toLocaleString(undefined,{timeZone:data.timezone})}>{new Date(item.at).toLocaleDateString(undefined,{timeZone:data.timezone,month:'short',day:'numeric',year:'numeric'})}<small>{new Date(item.at).toLocaleTimeString(undefined,{timeZone:data.timezone,hour:'2-digit',minute:'2-digit'})}</small></time></article>)}</div>
            {data.nextOffset!=null&&<button disabled={busy} onClick={more}>Load more contributions</button>}</div></details></>}
        {appDialog&&data?.canManage&&data.githubAppEnabled&&<GitHubAppConnect root={root} initialResult={appResult} repository={data?.repository} connected={data?.githubConnection==='app'} onClose={()=>setAppDialog(false)} onConnected={()=>{setAppDialog(false);load();}}/>}

    </section>;
}
