import { Sauna, defaults, sky } from '../../src/model.ts'
const c = { ...defaults }, s = new Sauna(); s.start(c)
const adv = (sec) => { for (let i = 0; i < sec * 60; i++) s.step(1/60, c) }
for (let k=0;k<4;k++){ s.act('wood', c); adv(1.2) }
s.act('light', c)
let t=0
for (let i=0;i<14;i++){ adv(20); t+=20; console.log(t,'air',s.air.toFixed(1),'stones',s.stones.toFixed(0),'vap',s.vapour.toFixed(1),'RH',s.humidity.toFixed(1),'fuel',s.fuel.toFixed(2),'body',s.bodyHeat.toFixed(2)) }
for (let p=0;p<3;p++){ s.act('pour', c); for(let j=0;j<6;j++){adv(1); console.log('pour',p,j,'air',s.air.toFixed(1),'vap',s.vapour.toFixed(1),'RH',s.humidity.toFixed(1))} adv(10)}
console.log('outdoor by season', [0,1,2,3].map(se=>sky({...c,season:se}).outdoor.toFixed(1)))
