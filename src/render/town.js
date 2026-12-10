// Pre-renders the static town map to an offscreen canvas.
import { G } from '../state.js';
import { CROP, DOOR, FENCE, FLOOR, H, PAVE, ROAD, T, TREE, TX, W, WALL, bid, map } from '../core.js';
import { KIND } from '../world/locations.js';

const town=document.createElement('canvas');town.width=W*T;town.height=H*T;
function drawTown(){
  const g=town.getContext('2d');
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const i=y*W+x,t=map[i],n=Math.random()*10,ctry=x>=TX;let c;
    if(t===ROAD)c=ctry&&(y<G.MR.p||y>G.MR.p+3)?[104,90,70]:[56,59,64];else if(t===PAVE)c=[92,95,98];else if(t===WALL)c=[43,36,32];
    else if(t===FLOOR||t===DOOR)c=KIND[G.L[bid[i]].kind].f;else if(t===CROP)c=y%2?[110,84,56]:[86,124,52];else c=ctry?[70,98,54]:[62,88,50];
    g.fillStyle=`rgb(${c[0]+n},${c[1]+n},${c[2]+n})`;g.fillRect(x*T,y*T,T,T);
    if(t===WALL){g.fillStyle='#5a4c41';g.fillRect(x*T,y*T,T,2)}
    if(t===PAVE&&x%3===0){g.fillStyle='#ffffff30';g.fillRect(x*T,y*T+2,1,T-4)}
    if(t===FENCE){g.fillStyle='#8a6a44';g.fillRect(x*T,y*T+4,T,2);g.fillRect(x*T+4,y*T,2,T)}
    if(t===TREE){g.fillStyle='#24391c';g.beginPath();g.arc(x*T+5,y*T+6,5,0,7);g.fill();g.fillStyle='#3f6630';g.beginPath();g.arc(x*T+4,y*T+4,3.4,0,7);g.fill()}
  }
  const line=(x1,y1,x2,y2)=>{g.moveTo(x1*T,y1*T);g.lineTo(x2*T,y2*T)};
  g.lineWidth=1;g.strokeStyle='#d9cf8a66';g.setLineDash([4,5]);g.beginPath();
  for(const r of G.roadV)if(r.w===2)line(r.p+1,0,r.p+1,H);else{line(r.p+1,0,r.p+1,H);line(r.p+3,0,r.p+3,H)}
  for(const r of G.roadH)if(r.w===2)line(0,r.p+1,TX,r.p+1);else{line(0,r.p+1,TX,r.p+1);line(0,r.p+3,TX,r.p+3)}
  line(TX,G.MR.p+2,W,G.MR.p+2);g.stroke();
  g.setLineDash([]);g.lineWidth=2;g.strokeStyle='#e8d36a99';g.beginPath();
  for(const r of G.roadV)if(r.w===4)line(r.p+2,0,r.p+2,H);
  for(const r of G.roadH)if(r.w===4)line(0,r.p+2,TX,r.p+2);g.stroke();
  g.fillStyle='#c0392b';for(const l of G.L)if(l.kind==='petrol')for(let k=0;k<3;k++)g.fillRect((l.x0+l.w+1+k*2)*T,(l.y0+2)*T,T*.8,T*.8);
}

export { town, drawTown };
