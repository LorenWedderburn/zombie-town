// Pre-renders the static town map to an offscreen canvas.
import { G } from '../state.js';
import { CROP, DOOR, FENCE, FLOOR, FX, H, PAVE, ROAD, T, TREE, W, WALL, bid, map } from '../core.js';
import { KIND } from '../world/locations.js';

const town=document.createElement('canvas');town.width=W*T;town.height=H*T;
function drawTown(){
  const g=town.getContext('2d');
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const i=y*W+x,t=map[i],n=Math.random()*10;let c;
    if(t===ROAD)c=[56,59,64];else if(t===PAVE)c=[92,95,98];else if(t===WALL)c=[43,36,32];
    else if(t===FLOOR||t===DOOR)c=KIND[G.L[bid[i]].kind].f;else if(t===CROP)c=y%2?[110,84,56]:[86,124,52];else c=[62,88,50];
    g.fillStyle=`rgb(${c[0]+n},${c[1]+n},${c[2]+n})`;g.fillRect(x*T,y*T,T,T);
    if(t===WALL){g.fillStyle='#5a4c41';g.fillRect(x*T,y*T,T,2)}
    if(t===PAVE&&x%3===0){g.fillStyle='#ffffff30';g.fillRect(x*T,y*T+2,1,T-4)}
    if(t===FENCE){g.fillStyle='#8a6a44';g.fillRect(x*T,y*T+4,T,2);g.fillRect(x*T+4,y*T,2,T)}
    if(t===TREE){g.fillStyle='#24391c';g.beginPath();g.arc(x*T+5,y*T+6,5,0,7);g.fill();g.fillStyle='#3f6630';g.beginPath();g.arc(x*T+4,y*T+4,3.4,0,7);g.fill()}
  }
  g.strokeStyle='#d9cf8a55';g.lineWidth=1;g.setLineDash([4,5]);g.beginPath();
  for(const v of G.roadV){g.moveTo((v+1)*T,0);g.lineTo((v+1)*T,H*T)}
  for(const h of G.roadH){g.moveTo(0,(h+1)*T);g.lineTo((h===G.MR?W:FX)*T,(h+1)*T)}
  g.stroke();g.setLineDash([]);
}

export { town, drawTown };
