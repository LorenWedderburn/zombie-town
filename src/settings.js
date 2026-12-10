// Tunable outbreak settings and slider definitions.

const P={surv:16,civ:240,z0:10,zs:1,bite:40};
const SL=[['surv','Named survivors',4,24,1,v=>v],['civ','Civilians',0,400,25,v=>v],['z0','Starting zombies',1,40,1,v=>v],['zs','Zombie speed',.5,2.2,.1,v=>(+v).toFixed(1)+'×'],['bite','Infection chance per bite',10,100,5,v=>v+'%']];

export { P, SL };
