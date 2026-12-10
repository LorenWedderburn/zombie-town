// Clock, day/night, the event log and speech bubbles.
import { G } from '../state.js';
import { DAY } from '../core.js';

const hour=()=>(6+(G.clock/DAY)*24)%24;
const dayNo=()=>Math.floor((G.clock/DAY*24+6)/24)+1;
const darkness=()=>{const h=hour();return h>=20||h<5?1:h>=19?h-19:h<6?6-h:0};
const stamp=()=>{const h=hour();return `D${dayNo()} ${String(Math.floor(h)).padStart(2,'0')}:${String(Math.floor(h%1*60)).padStart(2,'0')}`};
function log(s,txt,soc){G.logs.unshift({t:stamp(),txt,c:s?s.col:'#9ba191',soc});if(G.logs.length>80)G.logs.pop();G.logDirty=true}
function say(s,txt){s.th=txt;s.thT=5}

export { hour, dayNo, darkness, stamp, log, say };
