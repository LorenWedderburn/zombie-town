// Procedural town: road grid, mall, civic ring, residential blocks and farmland.
import { G } from '../state.js';
import { CROP, FENCE, FX, GRASS, H, PAVE, ROAD, TREE, W, bid, map, ri, shuffle } from '../core.js';
import { building, loc, mall, set } from './locations.js';

function genTown(){
  map.fill(GRASS);bid.fill(-1);G.L=[];G.roadV=[];G.roadH=[];
  for(let p=ri(1,3);p<FX-12;p+=ri(12,14))G.roadV.push(p);
  G.roadV.push(FX-2);
  for(let p=ri(1,3);p<H-4;p+=ri(11,13))G.roadH.push(p);
  G.MR=G.roadH[Math.floor(G.roadH.length/2)];
  for(const v of G.roadV)for(let y=0;y<H;y++){set(v,y,ROAD);set(v+1,y,ROAD)}
  for(const h of G.roadH)for(let x=0;x<(h===G.MR?W:FX);x++){set(x,h,ROAD);set(x,h+1,ROAD)}
  const xs=[0,...G.roadV.slice(0,-1).map(v=>v+2)],xe=G.roadV,ys=[0,...G.roadH.map(v=>v+2)],ye=[...G.roadH,H];
  const nc=xs.length,nr=ys.length,used=new Set(),K=(i,j)=>i+','+j;
  // mall: merge a 2x2 block of the centre
  const ci=Math.max(0,Math.floor(nc/2)-1),rj=Math.max(0,Math.floor(nr/2)-1);
  {const x0=xs[ci],x1=xe[Math.min(nc-1,ci+1)],y0=ys[rj],y1=ye[Math.min(nr-1,rj+1)];
    for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)set(x,y,PAVE);
    mall(x0+2,y0+2,x1-x0-4,y1-y0-4);
    for(const i of [ci,ci+1])for(const j of [rj,rj+1])used.add(K(i,j))}
  // civic ring around the mall
  const civic=shuffle(['police','hospital','hardware','church','school']);
  const ring=[[ci-1,rj],[ci+2,rj+1],[ci,rj-1],[ci+1,rj+2],[ci-1,rj+1],[ci+2,rj],[ci,rj+2],[ci+1,rj-1]];
  for(const [i,j] of ring){
    if(!civic.length)break;if(i<0||j<0||i>=nc||j>=nr||used.has(K(i,j)))continue;
    const w=xe[i]-xs[i],h=ye[j]-ys[j];if(w<8||h<7)continue;
    const kind=civic.pop();building(kind,xs[i]+1,ys[j]+1,w-2,h-2,'civic',kind!=='church');used.add(K(i,j));
  }
  // residential everywhere else in town
  for(let i=0;i<nc;i++)for(let j=0;j<nr;j++){
    if(used.has(K(i,j)))continue;const x0=xs[i],y0=ys[j],w=xe[i]-x0,h=ye[j]-y0;if(w<6||h<6)continue;
    if(Math.random()<.12){for(let y=y0+1;y<y0+h-1;y++)for(let x=x0+1;x<x0+w-1;x++)if(Math.random()<.12)set(x,y,TREE);continue}
    const n=w>=19?3:w>=12?2:1,seg=Math.floor(w/n);
    for(let k=0;k<n;k++){const hx=x0+k*seg,hw=(k===n-1?x0+w-hx:seg)-2;
      const hh=h-2>8&&Math.random()<.5?h-4:h-2;building('house',hx+1,y0+1+(h-2-hh),hw,hh,'res')}
  }
  // farmland east of the boundary road
  const plots=[];
  for(let x=FX+1;x<W-6;){const cw=Math.min(ri(10,12),W-1-x);
    for(const [a,b] of [[1,G.MR-1],[G.MR+3,H-1]])for(let y=a;y<b-5;){const rh=Math.min(ri(7,9),b-y);plots.push([x,y,cw,rh,Math.abs(y+rh-G.MR)<3||Math.abs(y-G.MR-3)<1]);y+=rh+1}
    x+=cw+1}
  plots.sort((a,b)=>b[4]-a[4]);
  let fh=false,barn=false,fn=1;
  for(const [x,y,w,h] of plots){
    if(!fh){building('farmhouse',x+1,y+1,w-2,h-2,'farm');fh=true;continue}
    if(!barn){building('barn',x+1,y+1,w-2,h-2,'farm',false);barn=true;continue}
    if(Math.random()<.18){for(let yy=y;yy<y+h;yy++)for(let xx=x;xx<x+w;xx++)if(Math.random()<.14)set(xx,yy,TREE);continue}
    const l=loc('field',x,y,w,h,'farm');l.name=l.base='Field '+(fn++);
    for(let yy=y;yy<y+h;yy++)for(let xx=x;xx<x+w;xx++)set(xx,yy,(xx===x||yy===y||xx===x+w-1||yy===y+h-1)?FENCE:CROP,l.id);
    const gy=y+h-1<G.MR?y+h-1:y,gx=ri(x+1,x+w-3);set(gx,gy,CROP,l.id);set(gx+1,gy,CROP,l.id);
  }
  let n=1;for(const l of G.L)if(l.kind==='house')l.name=l.base='No. '+(n++);
}

export { genTown };
