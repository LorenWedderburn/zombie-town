// One simulation tick for the whole world.
import { G } from '../state.js';
import { DAY, DT, TS, dist, pick, rnd } from '../core.js';
import { P } from '../settings.js';
import { radioTick, report, witness } from './awareness.js';
import { civRoutine } from './civilians.js';
import { bounce, flowStep, follow, hash, inL, pathTo, pathToP, sense, slide } from './movement.js';
import { alive } from './people.js';
import { officer } from './police.js';
import { infect, turn } from './social.js';
import { survivor } from './survivor.js';
import { darkness, log, say } from './time.js';
import { vehicleStep } from './vehicles.js';

function step(){
  G.clock+=DT;hash();G.radioT-=DT;
  if(Math.floor(G.clock/(DAY/24))!==Math.floor((G.clock-DT)/(DAY/24))){let c=0,p=0,z=0,i=0;for(const a of G.ag){if(a.type==='c')c++;else if(a.type==='p')p++;else if(a.type==='z')z++;else if(a.type==='i')i++}
    G.hist.push({c:G.clock,s:G.S.filter(alive).length,civ:c+p,z,i});if(z>G.peakZ)G.peakZ=z}
  radioTick();
  const night=darkness()>.5,zsp=P.zs*(night?1.3:1);
  const pst=G.L.find(l=>l.kind==='police');if(pst){const j=G.ag.filter(a=>a.jail===pst&&a.type==='z');if(j.length>=5&&Math.random()<DT*.004/TS){for(const z of j)z.jail=null;log(null,`The holding cells at the police station gave way. ${j.length} prisoners are loose.`,0,'breach')}}
  for(const l of G.L)if(l.kind==='field'){l.rg+=DT;if(l.rg>18*TS){l.rg=0;if(l.stock.food<16)l.stock.food++}}
  for(const a of G.ag){
    if(a.dead)continue;
    if(a.inCar&&!a.name)continue;
    if(a.type==='s'){survivor(a,night);continue}
    a.cd-=DT;a.a+=rnd(-1,1)*DT*2.5;
    if(a.type==='p'){officer(a,night);continue}
    if(a.type==='z'&&a.held)continue;
    if(a.type==='z'){
      const n=sense(a,night?8:6,b=>!b.inCar&&(b.type==='c'||b.type==='s'||b.type==='p'));a.chase=!!n;
      if(!n&&G.movers.length){let mv=null,bd=100;for(const v of G.movers){const d=(v.x-a.x)**2+(v.y-a.y)**2;if(d<bd){bd=d;mv=v}}if(mv)a.a=Math.atan2(mv.y-a.y,mv.x-a.x)+rnd(-.3,.3)}
      if(n){const v=n[0];a.a=Math.atan2(v.y-a.y,v.x-a.x)+rnd(-.25,.25);
        if(n[1]<.7&&a.cd<=0){a.cd=.7;
          if(Math.random()<P.bite/100){if(v.name)infect(v);else{if(v.type==='p'){log(null,`${v.pname} was bitten${v.aware?'':' trying to make an arrest'}.`,0,'bite');if(v.held){v.held.held=null;v.held=null}}v.type='i';v.t=rnd(8,16)*TS;witness(v.x,v.y,20);report(v.type==='p'?4:.8,v.type==='p'?1:.5)}}
          else if(v.name){v.hp-=25;say(v,'Argh! It got me!');if(v.hp<=0)turn(v,'was torn apart and rose again')}}}
      bounce(a,n?zsp:zsp*.4);
    }else if(a.type==='i'){a.t-=DT;
      if(a.name){if(a.thT>0)a.thT-=DT;
        if(a.bedL&&inL(a,a.bedL))a.status=(a.bedL.kind==='hospital'?'Admitted to ':'In bed at ')+a.bedL.name;
        else if(a.carer&&a.carer.type==='s'&&a.carer.goal&&a.carer.goal.kind==='carry'){const c=a.carer;a.status='Being helped by '+c.first;a.repT-=DT;if(a.repT<=0){a.repT=1;a.path=pathToP(a,c)}if(dist(a,c)>1.3)follow(a,1.5)}
        else{a.carer=null;const tg=a.bedL||a.home;
          if(inL(a,tg)){if(!a.bedL){a.bedL=tg;log(a,`${a.first} went to lie down at ${tg.name}, feverish.`,0,'care')}}
          else{a.status='Stumbling home, feverish';if(!flowStep(a,tg,.9)){a.repT-=DT;if(a.repT<=0||!a.path){a.repT=3;a.path=pathTo(a,tg)}follow(a,.9)}}
          if(a.thT<=0&&Math.random()<.003)say(a,pick(['I feel awful…','So hungry…','My head…']))}}
      else if(a.home)civRoutine(a);else bounce(a,.6);
      if(a.t<=0){if(a.name)turn(a,a.bedL&&inL(a,a.bedL)?`died in ${a.bedL.kind==='hospital'?'a hospital bed':'bed'} and got back up`:'has turned');else{a.type='z';witness(a.x,a.y,35);report(1)}}}
    else{const n=sense(a,night?4.5:7,b=>b.type==='z'&&!b.jail);
      if(n&&(a.aw||n[1]<1)){a.aw=true;a.hide=true;a.path=null;a.goL=null;a.wait=0;a.a=Math.atan2(a.y-n[0].y,a.x-n[0].x)+rnd(-.5,.5);bounce(a,2.2)}
      else if(n&&a.cur&&n[1]>1.8&&n[1]<5){a.a=Math.atan2(n[0].y-a.y,n[0].x-a.x);slide(a,.5)}
      else civRoutine(a)}
  }
  for(const v of G.V)vehicleStep(v);G.movers=G.V.filter(v=>v.driver&&v.spd>1);
  for(const a of G.ag)if(a.dead&&a.name){a.gone=true;log(a,`What was once ${a.first} was put down.`,0,'putdown')}
  G.ag=G.ag.filter(a=>!a.dead);
  for(const s of G.shots)s.l-=DT;G.shots=G.shots.filter(s=>s.l>0);
}

export { step };
