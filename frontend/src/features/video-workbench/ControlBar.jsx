import { useState } from "react";
import { formatTime } from "./utils/time";

const icons={
 play:<path d="m8 5 12 7-12 7Z" fill="currentColor" stroke="none"/>,
 pause:<><path d="M9 5v14M15 5v14" strokeWidth="3"/></>,
 volume:<><path d="M3 9h4l5-4v14l-5-4H3zM15 9a4 4 0 0 1 0 6M18 6a8 8 0 0 1 0 12"/></>,
 mute:<path d="M3 9h4l5-4v14l-5-4H3zM16 9l5 6m0-6-5 6"/>,
 full:<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5"/>,
 exit:<path d="M4 9h5V4m6 0v5h5m0 6h-5v5m-6 0v-5H4"/>,
 back:<><path d="M10 5 4 10l6 5M4 10h10a6 6 0 0 1 0 12"/><path d="M12 4h1m4 0h1"/></>,
 forward:<><path d="m14 5 6 5-6 5m6-5H10a6 6 0 0 0 0 12"/><path d="M6 4h1m4 0h1"/></>
};
function ControlIcon({name}){return <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{icons[name]}</svg>}
function IconButton({name,label,onClick,disabled=false}){return <button type="button" className="wb-player-button" aria-label={label} title={label} disabled={disabled} onClick={onClick}><ControlIcon name={name}/></button>}
export default function ControlBar({notes,currentTime,duration,activeNoteIds=[],isPlaying,isMuted,isFull,ready,volume,rate,rates,onVolume,onRate,onTogglePlay,onToggleMute,onToggleFull,onSeek}){
 const [hovered,setHovered]=useState(null);
 const total=Number.isFinite(duration)&&duration>0?duration:0;
 const position=Math.min(total,Math.max(0,Number(currentTime)||0));
 const percent=time=>total?Math.min(100,Math.max(0,(time/total)*100)):0;
 const jump=amount=>onSeek(Math.min(total,Math.max(0,position+amount)));
 return <div className="wb-control-bar">
   <div className="wb-track">
     <input className="wb-seek-range" type="range" min="0" max={total||1} step="any" value={position} disabled={!ready||!total} aria-label="Playback position" aria-valuetext={formatTime(position)+" of "+formatTime(total)} style={{'--seek-progress':percent(position)+'%'}} onChange={event=>onSeek(Number(event.target.value))}/>
     {total>0&&notes.map(note=><button key={note.id} type="button" disabled={!ready} className={'wb-marker'+(activeNoteIds.includes(note.id)?' is-active':'')} data-kind={note.kind} data-resolved={Boolean(note.resolved)} style={{left:percent(note.time)+'%'}} onMouseEnter={()=>setHovered(note)} onMouseLeave={()=>setHovered(null)} onFocus={()=>setHovered(note)} onBlur={()=>setHovered(null)} onClick={()=>onSeek(note.time)} aria-label={'Jump to '+(note.kind==='question'?'question':'note')+' at '+formatTime(note.time)} title={(note.title||'Note')+' · '+formatTime(note.time)}/>)}
     {hovered&&<div className="wb-marker-card" role="tooltip" style={{left:Math.min(78,Math.max(22,percent(hovered.time)))+'%'}}><strong>{hovered.title||'Note'}</strong><p>{hovered.content}</p><small>{formatTime(hovered.time)} · {hovered.author}</small></div>}
   </div>
   <div className="wb-control-row">
     <IconButton name={isPlaying?'pause':'play'} label={isPlaying?'Pause':'Play'} onClick={onTogglePlay} disabled={!ready}/>
     <button type="button" className="wb-skip" aria-label="Back 10 seconds" title="Back 10 seconds" disabled={!ready||!total} onClick={()=>jump(-10)}>−10</button>
     <button type="button" className="wb-skip" aria-label="Forward 10 seconds" title="Forward 10 seconds" disabled={!ready||!total} onClick={()=>jump(10)}>+10</button>
     <span className="wb-time-readout" aria-live="off"><strong>{formatTime(position)}</strong><span> / {formatTime(total)}</span></span>
     <div className="wb-control-spacer"/>
     <IconButton name={isMuted?'mute':'volume'} label={isMuted?'Unmute':'Mute'} onClick={onToggleMute} disabled={!ready}/>
     <input className="wb-volume-range" type="range" min="0" max="100" value={isMuted?0:volume} aria-label="Volume" disabled={!ready} onChange={event=>onVolume(Number(event.target.value))}/>
     <select className="wb-rate" aria-label="Playback speed" title="Playback speed" value={rate} onChange={event=>onRate(Number(event.target.value))} disabled={!ready}>{rates.map(value=><option key={value} value={value}>{value}×</option>)}</select>
     <IconButton name={isFull?'exit':'full'} label={isFull?'Exit fullscreen':'Fullscreen'} onClick={onToggleFull}/>
   </div>
 </div>;
}
