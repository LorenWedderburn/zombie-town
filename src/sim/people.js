// Names, traits, relationship kinds and trust helpers.
import { G } from '../state.js';
import { clamp, pick, rnd } from '../core.js';

const FIRST=['Maya','Tom','Priya','Dev','Grace','Callum','Aisha','Joe','Hannah','Marcus','Ivy','Sam','Nadia','Ollie','Rosa','Kwame','Ellie','Finn','Leah','Arjun','Bea','Theo','Zara','Owen','Mei','Luca','Esther','Ravi','Clara','Jonah'];
const SUR=['Okafor','Patel','Hughes','Novak','Reid','Chen','Walsh','Mensah','Kowalski','Shah','Bennett','Ali','Doyle','Haddad'];
const HUES=['#ffd34d','#ff6fa8','#6fd3ff','#c38bff','#ffffff','#ff9f6f','#7fffd4','#f0e68c','#ffb3c7','#9fb8ff','#ffe0a3','#d4a5ff','#ffcf99','#a3f7ff'];
const TRAITS=['Brave','Cowardly','Medic','Scavenger','Night owl','Ex-cop','Athlete','Generous','Selfish','Farmer'];
const CLASH=[['Brave','Cowardly'],['Generous','Selfish']];
const KL={partner:'Partner',sibling:'Sibling',parent:'Parent',child:'Child',friend:'Friend',neighbour:'Neighbour',stranger:'Stranger',met:'Acquaintance',rival:'Rival'};
const FAMILY=['partner','sibling','parent','child'];

const SPEEDS=[1,2,4,8];
const COPS=['Officer Harris','Officer Byrne','Sergeant Kaur','Officer Mills','Officer Grant'];
const has=(s,t)=>s.traits.includes(t);
const alive=s=>s.type==='s'&&!s.gone;
const rel=(a,b)=>G.R[a.id][b.id];
const trust=(a,b,d)=>{const r=rel(a,b);r.t=clamp(r.t+d,0,100)};
const link=(a,b,k,kb,t)=>{G.R[a.id][b.id]={k,t:clamp(t+rnd(-5,5),0,100)};G.R[b.id][a.id]={k:kb,t:clamp(t+rnd(-5,5),0,100)}};
function traits(){const t=[pick(TRAITS)];if(Math.random()<.55){const u=pick(TRAITS);if(u!==t[0]&&!CLASH.some(([a,b])=>(t[0]===a&&u===b)||(t[0]===b&&u===a)))t.push(u)}return t}

export { FIRST, SUR, HUES, TRAITS, CLASH, KL, FAMILY, SPEEDS, COPS, has, alive, rel, trust, link, traits };
