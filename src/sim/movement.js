// Collision, spatial hash, line of sight, BFS pathfinding and steering.
import { G } from '../state.js';
import { CROP, DOOR, DT, FENCE, FLOOR, GRASS, H, PAVE, ROAD, TREE, W, WALL, WATER, WINDOW, bid, map, rnd, ti } from '../core.js';
import { log, say } from './time.js';
import { smash, winOpaque, winOpen } from './windows.js';

const solid=(x,y)=>{if(x<0||y<0||x>=W||y>=H)return true;const i=Math.floor(y)*W+Math.floor(x),t=map[i];if(t===WINDOW){const w=G.WIN.get(i);return !(w&&winOpen(w))}return t===WALL||t===TREE||t===FENCE||t===WATER};
const opaque=(x,y)=>{const i=Math.floor(y)*W+Math.floor(x),t=map[i];if(t===WINDOW){const w=G.WIN.get(i);return !w||winOpaque(w)}return t===WALL||t===TREE};
const isIn=(c,id)=>bid[c]===id&&(map[c]===FLOOR||map[c]===CROP);
function blocked(a,x,y){
  if(x<0||y<0||x>=W||y>=H)return true;
  {const i=Math.floor(y)*W+Math.floor(x);
    if(map[i]===WINDOW){const w=G.WIN.get(i);if(!w)return true;
      if(winOpen(w)){if(a.name&&a.type==='s'&&w.shards&&Math.random()<.02){a.hp-=6;if(a.thT<=0)say(a,'Ow! Glass!')}return false}
      if(a.type==='z'){if(w.planks>0){w.hp-=DT*3;if(w.hp<=0){w.planks=0;w.hp=0;log(null,`Zombies tore the boards off a window at ${w.l.name}.`,0,'breach')}}
        else{w.hit+=DT*(a.chase?1:.04);if(w.hit>1.5)smash(w,null)}}
      return true}}
  if(solid(x,y))return true;
  const i=Math.floor(y)*W+Math.floor(x);
  if(a.jail&&bid[i]!==a.jail.id)return true;
  if(map[i]===DOOR&&a.type==='z'){const l=G.L[bid[i]];if(l.bar>0){l.bar-=DT*2.5;if(l.bar<=0){l.bar=0;log(null,`Zombies broke through the barricade at ${l.name}.`,0,'breach')}return true}}
  return false;
}
const outside=(mx=W)=>{for(;;){const x=rnd(.5,mx-.5),y=rnd(.5,H-.5),t=map[Math.floor(y)*W+Math.floor(x)];if(t===GRASS||t===ROAD||t===PAVE)return[x,y]}};
const inside=l=>{for(let k=0;k<200;k++){const x=rnd(l.x0+1,l.x0+l.w-1),y=rnd(l.y0+1,l.y0+l.h-1);if(isIn(Math.floor(y)*W+Math.floor(x),l.id))return[x,y]}return[l.cx,l.cy]};
const mk=(type,x,y)=>({x,y,a:rnd(0,6.283),type,t:0,cd:0,dead:false});
const CS=4,GW=Math.ceil(W/CS),GH=Math.ceil(H/CS);
function hash(){G.grid=Array.from({length:GW*GH},()=>[]);for(const a of G.ag)G.grid[Math.min(GH-1,a.y/CS|0)*GW+Math.min(GW-1,a.x/CS|0)].push(a)}
function los(a,b){const d=Math.hypot(b.x-a.x,b.y-a.y),n=Math.ceil(d*2);for(let k=1;k<n;k++)if(opaque(a.x+(b.x-a.x)*k/n,a.y+(b.y-a.y)*k/n))return false;return true}
function each(x,y,r,fn){const cx=x/CS|0,cy=y/CS|0,R2=Math.ceil(r/CS);for(let gy=Math.max(0,cy-R2);gy<=Math.min(GH-1,cy+R2);gy++)for(let gx=Math.max(0,cx-R2);gx<=Math.min(GW-1,cx+R2);gx++)for(const b of G.grid[gy*GW+gx])fn(b)}
function nearest(a,r,pred){let best=null,bd=r*r;each(a.x,a.y,r,b=>{if(b===a||b.dead||!pred(b))return;const d=(b.x-a.x)**2+(b.y-a.y)**2;if(d<bd){bd=d;best=b}});return best&&los(a,best)?[best,Math.sqrt(bd)]:null}
function zNear(x,y,r){let n=0;each(x,y,r,b=>{if(b.type==='z'&&!b.dead&&(b.x-x)**2+(b.y-y)**2<r*r)n++});return n}
function zInside(l){let n=0;each(l.cx,l.cy,Math.max(l.w,l.h)/2+1,b=>{if(b.type==='z'&&!b.dead&&bid[ti(b)]===l.id)n++});return n}
const prev=new Int32Array(W*H),Q=new Int32Array(W*H),D4=[[1,0],[-1,0],[0,1],[0,-1]];
function bfs(sx,sy,goal,pass){
  const s=Math.floor(sy)*W+Math.floor(sx);prev.fill(-2);let h=0,t=0;Q[t++]=s;prev[s]=-1;
  while(h<t){const c=Q[h++];if(c!==s&&goal(c)){const p=[];let k=c;while(k!==s){p.push(k);k=prev[k]}return p.reverse()}
    const cx=c%W,cy=c/W|0;for(const [dx,dy] of D4){const nx=cx+dx,ny=cy+dy;if(nx<0||ny<0||nx>=W||ny>=H)continue;const n=ny*W+nx;if(prev[n]!==-2)continue;if(pass){if(!pass(n))continue}else{const tt=map[n];if(tt===WALL||tt===TREE||tt===FENCE||tt===WATER)continue;if(tt===WINDOW&&!winOpen(G.WIN.get(n)))continue}prev[n]=c;Q[t++]=n}}
  return null;
}
const pathTo=(s,l)=>bfs(s.x,s.y,c=>isIn(c,l.id)&&Math.random()<.3)||bfs(s.x,s.y,c=>isIn(c,l.id));
const pathToP=(s,o)=>{const g=ti(o);return bfs(s.x,s.y,c=>c===g)};
function slide(a,sp){const dx=Math.cos(a.a)*sp*DT,dy=Math.sin(a.a)*sp*DT;if(!blocked(a,a.x+dx,a.y))a.x+=dx;if(!blocked(a,a.x,a.y+dy))a.y+=dy}
function bounce(a,sp){const dx=Math.cos(a.a)*sp*DT,dy=Math.sin(a.a)*sp*DT;if(!blocked(a,a.x+dx,a.y))a.x+=dx;else a.a=Math.PI-a.a+rnd(-.6,.6);if(!blocked(a,a.x,a.y+dy))a.y+=dy;else a.a=-a.a+rnd(-.6,.6)}
function follow(s,sp){if(!s.path||!s.path.length)return true;const i=s.path[0],tx=i%W+.5,ty=(i/W|0)+.5,d=Math.hypot(tx-s.x,ty-s.y);if(d<.3){s.path.shift();return!s.path.length}s.a=Math.atan2(ty-s.y,tx-s.x);slide(s,sp);return false}
const inL=(s,l)=>bid[ti(s)]===l.id;

export { solid, opaque, isIn, blocked, outside, inside, mk, CS, GW, GH, hash, los, each, nearest, zNear, zInside, prev, Q, D4, bfs, pathTo, pathToP, slide, bounce, follow, inL };
