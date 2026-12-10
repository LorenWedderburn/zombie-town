// Draws the live map: agents, barricades, night, labels, thought bubbles.
import { G } from '../state.js';
import { W, clamp } from '../core.js';
import { town } from './town.js';
import { alive, rel } from '../sim/people.js';
import { darkness } from '../sim/time.js';

const cv=document.getElementById('cv'),ctx=cv.getContext('2d');
function label(t,x,y,size){ctx.font=`700 ${size}px "Barlow Condensed",sans-serif`;const tw=ctx.measureText(t).width;ctx.fillStyle='#000b';ctx.fillRect(x-tw/2-4,y-size,tw+8,size*1.15);ctx.fillStyle='#f3efe2';ctx.fillText(t,x,y-size*.12)}
function bubble(x,y,txt,dpr){
  ctx.font=`600 ${12*dpr}px Barlow,sans-serif`;ctx.textAlign='left';const t=txt.length>42?txt.slice(0,41)+'…':txt,w=ctx.measureText(t).width+14*dpr,h=22*dpr;
  const bx=clamp(x-w/2,4,cv.width-w-4);let by=y-h-12*dpr;if(by<4)by=y+14*dpr;
  ctx.fillStyle='#f3efe2';ctx.beginPath();ctx.roundRect(bx,by,w,h,8*dpr);ctx.fill();ctx.fillStyle='#1d1d1a';ctx.fillText(t,bx+7*dpr,by+15*dpr);
}
function render(){
  const dpr=Math.min(2,devicePixelRatio||1),w=Math.round(cv.clientWidth*dpr),h=Math.round(cv.clientHeight*dpr);
  if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h}
  const k=w/W;ctx.imageSmoothingEnabled=false;ctx.drawImage(town,0,0,w,h);
  for(const l of G.L)if(l.bar>0){ctx.globalAlpha=.4+l.bar/170;ctx.fillStyle='#7a5530';for(const [x,y] of l.doors){ctx.fillRect(x*k,y*k+k*.15,k,k*.22);ctx.fillRect(x*k,y*k+k*.6,k,k*.22)}}
  ctx.globalAlpha=1;const d=darkness();
  if(d>0){ctx.fillStyle=`rgba(8,14,40,${d*.5})`;ctx.fillRect(0,0,w,h);ctx.fillStyle=`rgba(255,200,110,${d*.3})`;for(const s of G.S)if(alive(s)&&(s.sleeping||s.guarding)){ctx.beginPath();ctx.arc(s.x*k,s.y*k,k*1.6,0,7);ctx.fill()}}
  if(G.sel&&alive(G.sel)){ctx.lineWidth=Math.max(1,k*.12);for(const o of G.S){if(o===G.sel||!alive(o))continue;const t=rel(G.sel,o).t;if(t<55&&t>20)continue;
    ctx.strokeStyle=t>=55?`rgba(80,220,200,${.25+t/250})`:'rgba(255,80,80,.6)';ctx.beginPath();ctx.moveTo(G.sel.x*k,G.sel.y*k);ctx.lineTo(o.x*k,o.y*k);ctx.stroke()}}
  ctx.lineWidth=Math.max(1,k*.12);ctx.strokeStyle='#fff3b0';
  for(const s of G.shots){ctx.globalAlpha=s.l*4;ctx.beginPath();ctx.moveTo(s.x1*k,s.y1*k);ctx.lineTo(s.x2*k,s.y2*k);ctx.stroke()}
  ctx.globalAlpha=1;const r=Math.max(1.6,k*.28);
  for(const [t,c] of [['c','#8fb3d9'],['p','#3d6bff'],['i','#ff8a3d'],['z','#9be04a']]){ctx.fillStyle=c;ctx.beginPath();const rr=t==='z'?r*1.2:r;for(const a of G.ag)if(a.type===t&&!a.name){ctx.moveTo(a.x*k+rr,a.y*k);ctx.arc(a.x*k,a.y*k,rr,0,6.283)}ctx.fill()}
  for(const s of G.S){if(s.gone)continue;const R2=r*1.7;
    ctx.beginPath();ctx.arc(s.x*k,s.y*k,R2,0,7);ctx.fillStyle=s.type==='s'?s.col:s.type==='i'?'#ff8a3d':'#9be04a';ctx.fill();ctx.lineWidth=Math.max(1.5,k*.14);ctx.strokeStyle=s.type==='s'?'#111':s.col;ctx.stroke();
    if(s===G.sel){ctx.strokeStyle='#fff';ctx.lineWidth=2*dpr;ctx.beginPath();ctx.arc(s.x*k,s.y*k,R2+4*dpr,0,7);ctx.stroke()}}
  ctx.textAlign='center';const fs=Math.max(10*dpr,k*1.05);
  if(G.mallBox)label('Mall',(G.mallBox.x0+G.mallBox.w/2)*k,G.mallBox.y0*k-k*.2,fs*1.1);
  for(const l of G.L){if(['house','field','concourse'].includes(l.kind)&&!(G.sel&&l===G.sel.home))continue;
    if(l.area==='mall'){if(k*dpr>=14||k>=9)label(l.name,l.cx*k,(l.cy+.4)*k,fs*.75);continue}
    label(l.name,l.cx*k,l.y0*k-k*.2,fs)}
  ctx.textAlign='left';
  if(G.sel&&!G.sel.gone&&G.sel.th&&G.sel.thT>-20)bubble(G.sel.x*k,G.sel.y*k,G.sel.th,dpr);
}

export { cv, ctx, label, bubble, render };
