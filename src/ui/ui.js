// Side panel, survivor file, households roster, event log and controls.
import { G } from '../state.js';
import { H, W, esc, ri, rnd } from '../core.js';
import { cv } from '../render/renderer.js';
import { KNOW, KNOWL } from '../sim/awareness.js';
import { mk, solid } from '../sim/movement.js';
import { KL, SPEEDS, alive, rel } from '../sim/people.js';
import { reset } from '../sim/setup.js';
import { darkness, dayNo, log, stamp } from '../sim/time.js';

const $=id=>document.getElementById(id);
const status=s=>s.gone?'Put down':s.type==='z'?'Turned':s.status;
const tcol=t=>t>=60?'#50dcc8':t>=35?'#e0a94a':'#e8584a';
const barHTML=(l,v,c)=>`<div class="bar"><span>${l}</span><i><b style="width:${Math.round(v)}%;background:${c}"></b></i><em>${Math.round(v)}</em></div>`;
function fileUI(){
  if(!G.sel){$('file').innerHTML='<p class="empty">Tap a survivor on the map or in the list below.</p>';return}
  const s=G.sel,inv=s.inv,others=G.S.filter(o=>o!==s).sort((a,b)=>rel(s,b).t-rel(s,a).t).slice(0,8);
  $('file').innerHTML=`<h2><span class="dot" style="--k:${s.col}"></span>${esc(s.name)}</h2>
  <div class="fam">${esc(s.sur)} household · home: ${esc(s.home.name)} (barricade ${Math.round(s.home.bar)}%)</div>
  <div class="traits">${s.traits.map(t=>`<span class="tag">${esc(t)}</span>`).join('')}${s.gun?'<span class="tag">Armed</span>':''}</div>
  <div class="goal">${esc(status(s))}</div><div class="fam">Understanding: ${KNOWL[KNOW(s)]}${s.type==='i'?' · bitten':''}</div>
  ${s.th&&s.type==='s'?`<div class="thought">“${esc(s.th)}”</div>`:'<div style="height:10px"></div>'}
  <div class="bars">${barHTML('Knows',s.aw,'#ffd34d').replace(`<em>${Math.round(s.aw)}</em>`,`<em></em>`)}${barHTML('Health',Math.max(0,s.hp),'#e8584a')}${barHTML('Hunger',s.hunger,'#e0a94a')}${barHTML('Thirst',s.thirst,'#5aa9e6')}${barHTML('Tiredness',s.fatigue,'#9b8be0')}${barHTML('Fear',s.fear,'#d46fb0')}</div>
  <div class="inv"><span class="tag">Food ${inv.food}</span><span class="tag">Water ${inv.water}</span><span class="tag">Bandages ${inv.meds}</span><span class="tag">Ammo ${inv.ammo}</span><span class="tag">Planks ${inv.planks}</span><span class="tag">Kills ${s.kills}</span></div>
  <h3>Relationships</h3><div class="rels">${others.map(o=>{const r=rel(s,o);return `<div class="rel${alive(o)?'':' dead'}"><span>${esc(o.name)}</span><em>${KL[r.k]}</em><i><b style="width:${Math.round(r.t)}%;background:${tcol(r.t)}"></b></i></div>`}).join('')}</div>
  <p class="note">Bars show how much ${esc(s.first)} trusts each person.</p>`;
}
function rosterUI(){
  const groups={};for(const s of G.S)(groups[s.hh]=groups[s.hh]||[]).push(s);
  $('roster').innerHTML=Object.values(groups).map(g=>`<div class="hh"><h3>${esc(g[0].sur)} household</h3><div class="roster">${g.map(s=>`<button class="card${s===G.sel?' sel':''}${s.type!=='s'?' gone':''}" data-id="${s.id}"><h4><span class="dot" style="--k:${s.col}"></span>${esc(s.first)}</h4><p>${esc(status(s))}</p>
  <div class="mini"><i><b style="width:${Math.max(0,s.hp)}%;background:#e8584a"></b></i><i><b style="width:${100-s.hunger}%;background:#e0a94a"></b></i><i><b style="width:${100-s.thirst}%;background:#5aa9e6"></b></i></div></button>`).join('')}</div></div>`).join('');
}
function ui(){
  let c=0,i=0,z=0;for(const a of G.ag){if(a.type==='c'||a.type==='p')c++;else if(a.type==='i')i++;else if(a.type==='z')z++}
  const al=G.S.filter(alive).length;
  $('sS').textContent=al;$('sC').textContent=c;$('sI').textContent=i;$('sZ').textContent=z;
  $('hudDay').textContent=stamp().replace(/^D(\d+) /,'Day $1 · ');
  const d=darkness();$('hudN').textContent=d>.5?'Night: zombies faster':d>0?'Dusk':'Daytime';
  const hr=$('hudR');if(G.radioT>0){hr.hidden=false;hr.innerHTML='<b>Radio:</b> '+esc(G.radio)}else hr.hidden=true;
  fileUI();rosterUI();
  if(G.logDirty){$('log').innerHTML=G.logs.map(l=>`<li><time>${esc(l.t)}</time><span class="${l.soc==='radio'?'radio-l':l.soc?'soc':''}" style="color:${l.c}">${esc(l.txt)}</span></li>`).join('');G.logDirty=false}
  if(!G.ended&&(al===0||z+i===0)){
    G.ended=true;G.running=false;play.textContent='Play';
    $('endT').textContent=al?'The town is clear':'Every survivor is gone';
    $('endP').textContent=al?`${al} survivors made it to day ${dayNo()}. ${G.kills} zombies were put down.`:`The last of them fell on day ${dayNo()}.`;
    $('end').classList.add('on');
  }
}
const play=$('play');
G.onReset=()=>{$('end').classList.remove('on');play.textContent='Pause'};
play.addEventListener('click',()=>{if(G.ended)return;G.running=!G.running;play.textContent=G.running?'Pause':'Play'});
$('spd').addEventListener('click',()=>{G.spIdx=(G.spIdx+1)%SPEEDS.length;$('spd').textContent='Speed '+SPEEDS[G.spIdx]+'×'});
$('restart').addEventListener('click',()=>{reset(false);ui()});
$('newtown').addEventListener('click',()=>{reset(true);ui()});
$('again').addEventListener('click',()=>{reset(true);ui()});
$('drop').addEventListener('click',()=>{G.dropMode=!G.dropMode;$('drop').textContent='Tap drops zombie: '+(G.dropMode?'on':'off');$('drop').classList.toggle('on',G.dropMode)});
$('horde').addEventListener('click',()=>{const side=ri(0,3);let n=0;for(let i=0;i<60&&n<15;i++){const x=side===0?.5:side===1?W-.5:rnd(1,W-1),y=side===2?.5:side===3?H-.5:rnd(1,H-1);if(!solid(x,y)){G.ag.push(mk('z',x,y));n++}}log(null,`A horde of ${n} shambles in from the ${['west','east','north','south'][side]}.`)});
$('roster').addEventListener('click',e=>{const c=e.target.closest('.card');if(c){G.sel=G.S[+c.dataset.id];ui()}});
cv.addEventListener('pointerdown',e=>{
  const b=cv.getBoundingClientRect(),x=(e.clientX-b.left)/b.width*W,y=(e.clientY-b.top)/b.height*H;
  if(G.dropMode){if(!solid(x,y))G.ag.push(mk('z',x,y));return}
  let best=null,bd=3;for(const s of G.S){if(s.gone)continue;const d=Math.hypot(s.x-x,s.y-y);if(d<bd){bd=d;best=s}}
  G.sel=best;ui();
});

export { $, status, tcol, barHTML, fileUI, rosterUI, ui, play };
