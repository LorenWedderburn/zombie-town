// What people understand about the outbreak, witnessing, and radio broadcasts.
import { G } from '../state.js';
import { CROP, DAY, bid, map, ti } from '../core.js';
import { each, los } from './movement.js';
import { alive } from './people.js';
import { log, say, stamp } from './time.js';

// 0 = unaware (thinks they're sick or violent people), 1 = uneasy, 2 = knows the truth
const KNOW=s=>s.aw<30?0:s.aw<70?1:2;
const KNOWL=['Unaware','Uneasy','Knows the truth'];
function learn(s,amt){const b=KNOW(s);s.aw=Math.min(100,s.aw+amt);const a=KNOW(s);
  if(a>b){if(a===1)s.uneasyAt=s.uneasyAt||stamp();else s.learnedAt=s.learnedAt||stamp();if(a===1){log(s,`${s.first} is starting to think something is very wrong.`,1,'uneasy');say(s,"That wasn't normal. None of this is normal.")}
    else{log(s,`${s.first} now understands: the dead are walking.`,1,'learn');say(s,"They're not sick. They're dead. They're all dead.")}}}
function witness(x,y,amt){each(x,y,7,b=>{if(b.dead||(b.x-x)**2+(b.y-y)**2>49)return;
  if(b.type==='c'){if(Math.random()<.8)b.aw=true}
  else if(b.type==='p'){if(Math.random()<.5)b.aware=true}
  else if(b.type==='s'&&!b.sleeping&&los(b,{x,y}))learn(b,amt)})}
const at=(d,h)=>((d-1)*24+h-6)/24*DAY;
const BC=[
  {t:at(1,18),txt:'Local news: police report a spate of violent assaults across town. Residents are urged to stay indoors.',amt:10,civ:.15},
  {t:at(2,8),txt:'Health officials warn of a fever spreading through bites. Do not approach anyone acting aggressively.',amt:25,civ:.35},
  {t:at(2,20),txt:'Emergency broadcast: the infected do not respond to injury. Police are authorised to use lethal force.',amt:30,civ:.6,cops:1},
  {t:at(3,9),txt:'Emergency broadcast: the dead are rising. A bite is fatal. Destroy the brain. Barricade your homes.',amt:60,civ:.9,cops:1}
];

function broadcast(b){
  G.radio=b.txt;G.radioT=25;log(null,'Radio: '+b.txt,'radio','radio');
  for(const s of G.S)if(alive(s)){const c=ti(s);if(bid[c]>=0&&map[c]!==CROP){learn(s,b.amt);if(s.thT<=0)say(s,'Did you hear the radio?')}}
  for(const a of G.ag){if(a.type==='c'&&Math.random()<b.civ)a.aw=true;if(a.type==='p'&&b.cops)a.aware=true}
}

export { KNOW, KNOWL, learn, witness, at, BC, broadcast };
