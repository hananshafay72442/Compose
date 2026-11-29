import React from 'react';
import {AbsoluteFill,Audio,Img,Sequence,interpolate,spring,staticFile,useCurrentFrame,useVideoConfig,Composition,registerRoot,delayRender,continueRender} from 'remotion';
const plan=[
[0,4,'dashboard','Ideas belong together.','hook'],[4,6,'rooms','Create a room','tilt'],[6,8,'chat','Talk it through','punch'],[8,10,'tasks','Know what’s next','pan'],[10,12,'calendar','Plan every deadline','punch'],[12,14,'documents','Shared documents','tilt'],[14,16,'documents-after','Keep work organized','punch'],[16,18,'visual-board','Connect your ideas','pan'],[18,20,'visual-board-after','Make connections','punch'],[20,22,'whiteboard','Sketch it out','tilt'],[22,24,'whiteboard-after','One shared canvas','punch'],[24,26,'video','Review videos','pan'],[26,28,'video-after','Video Workbench','punch'],[28,31,'library','Organize your resources','tilt'],[31,34,'university','University work, together','pan'],[34,37,'pulse','See contributions','punch'],[37,39,'notifications','Stay in the loop','pan'],[39,40.5,'violet','Violet','theme'],[40.5,42,'cobalt','Cobalt','theme'],[42,43.5,'green','Pine Green','theme'],[43.5,45,'triptych','Three palettes','triptych'],[45,48,'dark','Light or dark','iris'],[48,52,'cta','Start your next project','cta']];
const frame=b=>Math.round(b*60/130*30),clamp={extrapolateLeft:'clamp',extrapolateRight:'clamp'};
const cap=(id,portrait)=>staticFile('captures/'+(portrait?'portrait':'landscape')+'/'+id+'.png');
const font='Space Grotesk, sans-serif',accent='#6452eb';
function Screen({id,portrait,style={}}){return <Img src={cap(id,portrait)} style={{width:'100%',height:'100%',objectFit:'contain',...style}}/>}
function Brand({size=44,light=false}){return <div style={{display:'flex',alignItems:'center',gap:12,fontWeight:700,fontSize:size,color:light?'#f0f1f5':'#252332'}}><Img src={staticFile('compose-icon.svg')} style={{width:size,height:size}}/>Compose</div>}
function Shot({s}){
 const [start,end,id,title,kind]=s;
 const f=useCurrentFrame(),{width,height,fps}=useVideoConfig(),portrait=height>width;
 const n=frame(end)-frame(start),p=interpolate(f,[0,n-1],[0,1],clamp),pop=spring({frame:f,fps,config:{damping:15,stiffness:240,mass:.65},durationInFrames:10});
 const cut=interpolate(f,[0,3],[1,0],clamp);
 const margin=portrait?40:80,top=portrait?205:184,bottom=portrait?75:65;
 const box={position:'absolute',left:margin,right:margin,top,bottom,overflow:'hidden',borderRadius:20,background:'#fcfbff',border:'1px solid #ded6f5'};
 let z=1,x=0,rot=0,blur=0;
 if(kind==='punch')z=interpolate(f,[0,7,n-1],[1.02,1.13,1.17],clamp);
 if(kind==='tilt'){z=1.04;rot=interpolate(f,[0,9],[-5,0],clamp);x=interpolate(f,[0,9],[30,0],clamp);}
 if(kind==='pan'){x=cut*width*.17;blur=cut*9;z=1.03;}
 if(kind==='hook')z=1+p*.025;
 const color={violet:'#6452eb',cobalt:'#245be2',green:'#23734f'}[id]||accent;
 if(kind==='cta')return <AbsoluteFill style={{background:'#16181d',color:'#f0f1f5',fontFamily:font,alignItems:'center',justifyContent:'center'}}><AbsoluteFill style={{opacity:.15}}><Screen id="dark" portrait={portrait}/></AbsoluteFill><div style={{display:'flex',alignItems:'center',flexDirection:'column',gap:32,zIndex:1,textAlign:'center',transform:'scale('+(.91+.09*pop)+')'}}><Brand light size={portrait?100:110}/><div style={{fontWeight:700,fontSize:portrait?60:70}}>{title}</div><div style={{fontSize:portrait?34:42,color:'#b5a9f5'}}>compose-lpcn.onrender.com</div></div></AbsoluteFill>;
 return <AbsoluteFill style={{background:'#fcfbff',fontFamily:font,color:'#252332'}}>
 <div style={{position:'absolute',top:portrait?45:30,left:margin,right:margin,display:'flex',justifyContent:'space-between',alignItems:'center'}}><div style={{clipPath:kind==='hook'?'inset(0 '+interpolate(f,[0,10],[100,0],clamp)+'% 0 0)':'none'}}><Brand size={portrait?46:42}/></div><div style={{width:portrait?105:170,height:5,background:'#e8e4f0'}}><div style={{background:color,width:((start+p*(end-start))/52*100)+'%',height:5}}/></div></div>
 <div style={{position:'absolute',top:portrait?105:82,left:margin,right:margin,fontSize:portrait?64:78,fontWeight:700,letterSpacing:-2,transform:'translateY('+((1-pop)*23)+'px)',lineHeight:1.1}}>{title}</div>
 {kind==='triptych'?<div style={{...box,display:'flex',flexDirection:portrait?'column':'row',gap:12,padding:10}}>{['violet','cobalt','green'].map((key,i)=><div key={key} style={{flex:1,minHeight:0,minWidth:0,overflow:'hidden',background:['#eee9ff','#eaf1ff','#e9f5ee'][i],borderRadius:12,display:'flex',flexDirection:'column'}}><div style={{padding:12,fontSize:26,fontWeight:700}}>{['Violet','Cobalt','Pine Green'][i]}</div><div style={{flex:1,minHeight:0,overflow:'hidden'}}><Screen id={key} portrait={portrait} style={{objectFit:'cover',objectPosition:'top'}}/></div></div>)}</div>:
 kind==='iris'?<div style={box}><Screen id="green" portrait={portrait}/><AbsoluteFill style={{clipPath:'circle('+interpolate(f,[3,15],[0,155],clamp)+'% at 92% 93%)'}}><Screen id="dark" portrait={portrait}/></AbsoluteFill>{f>20&&<AbsoluteFill style={{clipPath:'polygon(0 0,54% 0,45% 100%,0 100%)'}}><Screen id="green" portrait={portrait}/></AbsoluteFill>}</div>:
 <div style={{...box,borderColor:kind==='theme'?color:'#ded6f5',borderWidth:kind==='theme'?4:1}}><Screen id={id} portrait={portrait} style={{transformOrigin:'65% 45%',transform:'perspective(1500px) translateX('+x+'px) rotateY('+rot+'deg) scale('+z+')',filter:'blur('+blur+'px)'}}/></div>}
 </AbsoluteFill>;
}
function Film(){React.useEffect(()=>{const handle=delayRender('Compose fonts');Promise.all([new FontFace('Space Grotesk','url('+staticFile('fonts/space-grotesk-variable.ttf')+')',{weight:'300 700'}).load(),new FontFace('Manrope','url('+staticFile('fonts/manrope-variable.ttf')+')',{weight:'200 800'}).load()]).then(fs=>fs.forEach(f=>document.fonts.add(f))).finally(()=>continueRender(handle));},[]);return <AbsoluteFill style={{background:'#fcfbff'}}><Audio src={staticFile('compose-beat.wav')} volume={.8}/>{plan.map(s=><Sequence key={s[2]} from={frame(s[0])} durationInFrames={frame(s[1])-frame(s[0])} premountFor={10}><Shot s={s}/></Sequence>)}</AbsoluteFill>}
registerRoot(()=> <><Composition id="Landscape" component={Film} durationInFrames={720} fps={30} width={1920} height={1080}/><Composition id="Portrait" component={Film} durationInFrames={720} fps={30} width={1080} height={1920}/></>);
