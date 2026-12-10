// Procedural town: road grid, mall, civic ring, residential blocks and farmland.
import { G } from '../state.js';
import { CROP, FENCE, GRASS, H, PAVE, ROAD, TREE, TX, W, WALL, bid, map, ri, shuffle } from '../core.js';
import { D4, Q, prev } from '../sim/movement.js';
import { building, loc, mall, set } from './locations.js';

// Town grid west of TX (one boulevard and the main road are dual carriageways), industrial estate on the
// southern edge, mall and civic buildings in the middle; countryside east of TX with farmsteads and Hollow Farm.
const rectFree=(x0,y0,w,h)=>{if(x0<1||y0<1||x0+w>W-1||y0+h>H-1)return false;for(let y=y0;y<y0+h;y++)for(let x=x0;x<x0+w;x++)if(map[y*W+x]!==GRASS)return false;return true};
function field(x,y,w,h,name){
  const l=loc('field',x,y,w,h,'farm');l.name=l.base=name;
  for(let yy=y;yy<y+h;yy++)for(let xx=x;xx<x+w;xx++)set(xx,yy,(xx===x||yy===y||xx===x+w-1||yy===y+h-1)?FENCE:CROP,l.id);
  const gy=y+h-1<G.MR.p?y+h-1:y,gx=ri(x+1,x+w-3);set(gx,gy,CROP,l.id);set(gx+1,gy,CROP,l.id);return l;
}
function genTown(){
  map.fill(GRASS);bid.fill(-1);G.L=[];G.roadV=[];G.roadH=[];
  for(let p=ri(1,3);p<TX-14;p+=ri(13,15))G.roadV.push({p,w:2});
  G.roadV.push({p:TX-2,w:2});
  for(let p=ri(1,3);p<H-8;p+=ri(12,14))G.roadH.push({p,w:2});
  G.roadV[Math.floor(G.roadV.length/2)].w=4;
  G.MR=G.roadH[Math.floor(G.roadH.length/2)];G.MR.w=4;
  for(const r of G.roadV)for(let y=0;y<H;y++)for(let d=0;d<r.w;d++)set(r.p+d,y,ROAD);
  for(const r of G.roadH)for(let x=0;x<TX;x++)for(let d=0;d<r.w;d++)set(x,r.p+d,ROAD);
  for(let x=TX;x<W;x++){set(x,G.MR.p+1,ROAD);set(x,G.MR.p+2,ROAD)}
  const xs=[0,...G.roadV.slice(0,-1).map(r=>r.p+r.w)],xe=G.roadV.map(r=>r.p),ys=[0,...G.roadH.map(r=>r.p+r.w)],ye=[...G.roadH.map(r=>r.p),H];
  const nc=xs.length,nr=ys.length,used=new Set(),K=(i,j)=>i+','+j;
  // mall: merge a 2x2 block of the centre
  const ci=Math.max(0,Math.floor(nc/2)-1),rj=Math.max(0,Math.floor(nr/2)-1);
  {const x0=xs[ci],x1=xe[Math.min(nc-1,ci+1)],y0=ys[rj],y1=ye[Math.min(nr-1,rj+1)];
    for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)set(x,y,PAVE);
    mall(x0+3,y0+3,x1-x0-6,y1-y0-6);
    for(const i of [ci,ci+1])for(const j of [rj,rj+1])used.add(K(i,j))}
  // petrol station on the main road at the edge of town
  {const i=nc-1,j=ye.indexOf(G.MR.p);if(j>=0&&!used.has(K(i,j))){const x0=xs[i],y0=ys[j],w=xe[i]-x0,h=ye[j]-y0;
    for(let y=y0;y<y0+h;y++)for(let x=x0;x<x0+w;x++)set(x,y,PAVE);building('petrol',x0+1,y0+1,Math.min(8,w-2),Math.min(6,h-4),'civic',false);used.add(K(i,j))}}
  // civic ring around the mall
  const civic=shuffle(['police','hospital','hardware','church','school']);
  const ring=[[ci-1,rj],[ci+2,rj+1],[ci,rj-1],[ci+1,rj+2],[ci-1,rj+1],[ci+2,rj],[ci,rj+2],[ci+1,rj-1]];
  for(const [i,j] of ring){
    if(!civic.length)break;if(i<0||j<0||i>=nc||j>=nr-1||used.has(K(i,j)))continue;
    const w=xe[i]-xs[i],h=ye[j]-ys[j];if(w<8||h<7)continue;
    const kind=civic.pop();building(kind,xs[i]+1,ys[j]+1,w-2,h-2,'civic',kind!=='church');used.add(K(i,j));
  }
  // industrial estate along the southern edge: warehouses with paved yards
  const wk=shuffle(['foodwh','timber','depot','storage','bottling']);
  for(let i=0;i<nc&&wk.length;i++){const j=nr-1;if(used.has(K(i,j)))continue;const x0=xs[i],y0=ys[j],w=xe[i]-x0,h=ye[j]-y0;if(w<9||h<8)continue;
    for(let y=y0;y<y0+h;y++)for(let x=x0;x<x0+w;x++)set(x,y,PAVE);
    building(wk.pop(),x0+1,y0+1,w-2,h-4,'industrial',false);used.add(K(i,j))}
  // residential everywhere else in town
  for(let i=0;i<nc;i++)for(let j=0;j<nr;j++){
    if(used.has(K(i,j)))continue;const x0=xs[i],y0=ys[j],w=xe[i]-x0,h=ye[j]-y0;if(w<6||h<6)continue;
    if(Math.random()<.1){for(let y=y0+1;y<y0+h-1;y++)for(let x=x0+1;x<x0+w-1;x++)if(Math.random()<.12)set(x,y,TREE);continue}
    const n=w>=19?3:w>=12?2:1,seg=Math.floor(w/n);
    for(let k=0;k<n;k++){const hx=x0+k*seg,hw=(k===n-1?x0+w-hx:seg)-2;
      const hh=h-2>8&&Math.random()<.5?h-4:h-2;building('house',hx+1,y0+1+(h-2-hh),hw,hh,'res')}
  }
  // countryside: two small farmsteads down lanes off the main road
  const FS=shuffle(['Ashby Farm','Mill Lane Farm','Brook End Farm']);
  [[ri(TX+8,TX+11),Math.random()<.5],[ri(TX+22,TX+26),null]].forEach(([lx,north],f)=>{
    if(north===null)north=!FS.firstNorth;if(f===0)FS.firstNorth=north;
    const len=ri(13,18),y0=north?Math.max(8,G.MR.p+1-len):G.MR.p+3,y1=north?G.MR.p+1:Math.min(H-8,G.MR.p+3+len);
    for(let y=y0;y<y1;y++){set(lx,y,ROAD);set(lx+1,y,ROAD)}
    const ey=north?y0:y1-1,name=FS[f],by=north?ey-3:ey-4;
    if(rectFree(lx+3,by,8,7)){const l=building('farmhouse',lx+3,by,8,7,'farm');l.name=l.base=name}
    if(rectFree(lx-7,by,6,6)){const l=building('barn',lx-7,by,6,6,'farm',false);l.name=l.base=name+' barn'}
    const fy=north?by-8:by+8;
    if(rectFree(lx+3,fy,10,7))field(lx+3,fy,10,7,name+' field');
    if(rectFree(lx-11,fy,10,7))field(lx-11,fy,10,7,name+' paddock');
  });
  // Hollow Farm at the far end of the road
  const plots=[],HX=W-32;
  for(let x=HX;x<W-7;){const cw=Math.min(ri(9,11),W-2-x);
    for(const [a,b] of [[2,G.MR.p-1],[G.MR.p+5,H-2]])for(let y=a;y<b-5;){const rh=Math.min(ri(7,9),b-y);plots.push([x,y,cw,rh,Math.abs(y+rh-G.MR.p)<3||Math.abs(y-G.MR.p-5)<1]);y+=rh+1}
    x+=cw+1}
  plots.sort((a,b)=>b[4]-a[4]);
  let fh=false,barn=false,fn=1;
  for(const [x,y,w,h] of plots){
    if(!rectFree(x,y,w,h))continue;
    if(!fh){building('farmhouse',x+1,y+1,w-2,h-2,'farm');fh=true;continue}
    if(!barn){building('barn',x+1,y+1,w-2,h-2,'farm',false);barn=true;continue}
    if(Math.random()<.2){for(let yy=y;yy<y+h;yy++)for(let xx=x;xx<x+w;xx++)if(Math.random()<.14)set(xx,yy,TREE);continue}
    field(x,y,w,h,'Hollow Farm field '+(fn++));
  }
  // hedgerows along the country road, then woods
  for(let x=TX+1;x<W;x++)for(const y of [G.MR.p,G.MR.p+3])if(map[y*W+x]===GRASS&&map[y*W+x-1]!==ROAD&&map[y*W+x+1]!==ROAD&&Math.random()<.35)set(x,y,TREE);
  for(let b=0;b<10;b++){const cx=ri(TX+3,W-4),cy=ri(3,H-4),r=ri(3,6);
    for(let y=cy-r;y<=cy+r;y++)for(let x=cx-r;x<=cx+r;x++){if(x<TX||x>=W||y<0||y>=H||(x-cx)**2+(y-cy)**2>r*r)continue;
      let ok=map[y*W+x]===GRASS;for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){const t=map[(y+dy)*W+x+dx];if(t!==GRASS&&t!==TREE)ok=false}
      if(ok&&Math.random()<.45)set(x,y,TREE)}}
  let n=1;for(const l of G.L)if(l.kind==='house')l.name=l.base='No. '+(n++);
  computeParks();
}
// the road tile nearest to each location's doors: where vehicles park for it
function computeParks(){
  for(const l of G.L){const src=[];for(const [x,y] of l.doors)src.push(y*W+x);
    if(!src.length)for(let y=l.y0;y<l.y0+l.h;y++)for(let x=l.x0;x<l.x0+l.w;x++){const i=y*W+x;if(bid[i]===l.id&&map[i]===CROP)src.push(i)}
    l.park=-1;if(!src.length)continue;
    prev.fill(-2);let h=0,t=0;for(const s of src){Q[t++]=s;prev[s]=-1}
    while(h<t){const c=Q[h++];if(map[c]===ROAD||map[c]===PAVE){l.park=c;break}
      const cx=c%W,cy=c/W|0;for(const [dx,dy] of D4){const nx=cx+dx,ny=cy+dy;if(nx<0||ny<0||nx>=W||ny>=H)continue;const nn=ny*W+nx;if(prev[nn]!==-2)continue;const tt=map[nn];if(tt===WALL||tt===TREE||tt===FENCE)continue;prev[nn]=c;Q[t++]=nn}}
  }
}

export { rectFree, field, genTown, computeParks };
