const K = 5, Cc = 124000, Cs = 13800
const psat = (T) => 0.6112 * Math.exp((17.62 * T) / (243.12 + T))
const pv = (rho, T) => (rho * 0.4615 * (T + 273.15)) / 1000
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x))
function body(o = {}) { return { Tc: 37.0, Ts: 33.5, sweatL: 0, dose: 0, coldDose: 0, strain:0, prevTs: 33.5, glow:0, wet:0, heatA:0, coldA:0, alc:0, ...o } }
function step(b, env, dtGame) {
  const dt = dtGame * K
  const coldS = Math.max(0, 33.7 - b.Ts), warmC = Math.max(0, b.Tc - 36.8), coldC = Math.max(0, 36.8 - b.Tc)
  const skbf = clamp((6.3 + 15*b.alc + 75 * warmC) / (1 + 0.5 * coldS * (1 - 0.6*b.alc)), 0.5, 90)
  const Kcs = 5.28 + 1.163 * skbf
  const shiv = Math.min(250, (19.4 * coldS * coldC + 6 * coldS) * (1 + 0.4*b.coldA) * (1 - 0.5*b.alc))
  const M = env.M + shiv
  let qEnv, E = 0, cond = 0
  const Rcl = env.Rcl ?? 0
  if (env.mode === 'water') { qEnv = env.h * (env.T - b.Ts); b.wet = 1 }
  else {
    const Tr = env.Tr ?? env.T, h = env.hc + 4.7
    const Top = (env.hc*env.T + 4.7*Tr)/h
    qEnv = (Top - b.Ts) / (Rcl + 1 / h)
    const he = 16.5 * env.hc / (1 + 16.5*env.hc*Rcl*0.9)
    const Pa = pv(env.rho, env.T), Psk = psat(b.Ts)
    const Emax = he * (Psk - Pa)
    if (Emax < 0) cond = Math.min(450, -Emax)
    const onset = 36.85 - 0.25 * b.heatA
    const swMax = 380 * (1 + 0.3 * b.heatA) * (1 - 0.55 * clamp(b.sweatL / 2.0))
    const Esw = clamp(170 * (b.Tc - onset) + 22 * (b.Ts - 34), 0, swMax)
    const eff = 1 - 0.45 * (Esw / 380) ** 2
    E = Math.max(0, Math.min(Emax, Esw * eff + b.wet * Math.max(0, Emax)))
    if (Emax > 0) b.sweatL += (Esw * 1.9 * dt) / 2.43e6
    b.wet = Math.max(0, b.wet - dt * (Math.max(0, Emax) / 25000 + 0.002))
  }
  b.Ts += (dt * (qEnv - E + cond + Kcs * (b.Tc - b.Ts))) / Cs
  b.Tc += (dt * (0.92*M - Kcs * (b.Tc - b.Ts))) / Cc
  const dTs = ((b.Ts - b.prevTs) / dt) * 60; b.prevTs = b.Ts
  b.coldDose = b.coldDose * Math.exp(-dt / 300) + dt * Math.max(0, 22 - b.Ts) / 900
  const glowT = dTs > 0.05 && b.Tc > 36.8 ? clamp(b.coldDose) * clamp(dTs / 0.8) : 0
  b.glow += (glowT - b.glow) * (1 - Math.exp(-dt / (glowT > b.glow ? 15 : 90)))
  // cold strain (hypothermia + cold incapacitation): game meter feeding s.cold
  b.strain = clamp(b.strain + dt*(Math.max(0, 14 - b.Ts)/14*0.0016*(1-0.35*b.coldA) - (b.Ts>24?0.004:0)) ) 
  b.warmth = clamp(0.5 + 0.36*(b.Tc-37)/1.2 + 0.16*Math.tanh((b.Ts-34)/7) + 0.12*b.glow + 0.08*b.alc)
  return b
}
const sauna = (T, rho, extra={}) => ({ mode: 'air', T, rho, hc: 4.5, Tr: T + 8, M: 60, ...extra })
const limit = (b) => 38.2 + 0.35*b.heatA
function timeTo(env, thr, o) { const b = body(o); for (let t = 0; t < 1200; t += 1/30) { step(b, env, 1/30); if (b.Tc >= (thr==='lim'?limit(b):thr)) return t } return Infinity }
const fmt = (x) => (x === Infinity ? '>20' : (x / 60).toFixed(1))
console.log('Heat-up, game minutes (K=5). cols: Tc37.8 | limit(38.2) | 38.7 | limit adapted(heatA=1) | limit drunk(alc .6)')
//for (const [name, T, rho] of [['100 dry', 100, 7], ['90 dry', 90, 7], ['80 dry', 80, 7], ['80 +loyly 40', 80, 40], ['80 +loyly 70', 80, 70], ['70 dry', 70, 7], ['60 dry', 60, 7], ['60 humid 40', 60, 40], ['50 dry', 50, 7]])
//  console.log(name.padEnd(13), [37.8, 'lim', 38.7].map(th => fmt(timeTo(sauna(T, rho), th))).join(' | '), '|', fmt(timeTo(sauna(T,rho),'lim',{heatA:1})), '|', fmt(timeTo(sauna(T,rho),'lim',{alc:0.6})))
function cool(label, plungeS, waterT, airT, wind, Rcl, o={}) {
  const b = body(o)
  while (b.Tc < 38.2) step(b, sauna(85, 25), 1/30)
  const rows = []; const rec = (ph) => rows.push(`${ph.padEnd(6)} Tc ${b.Tc.toFixed(2)} Ts ${b.Ts.toFixed(1).padStart(5)} warmth ${(b.warmth*100).toFixed(0).padStart(3)}% glow ${b.glow.toFixed(2)} strain ${b.strain.toFixed(2)}`)
  rec('hot')
  for (let i = 1; i <= plungeS * 30; i++) { step(b, { mode: 'water', T: waterT, h: 300, M: 90 }, 1/30); if (i===150) rec('in5s') }
  rec('exit'); let minTc = b.Tc, tmin = 0
  for (let i = 1; i <= 240 * 30; i++) {
    step(b, { mode: 'air', T: airT, rho: 4, hc: 3 + 6*Math.sqrt(wind), Tr: airT, M: 70, Rcl }, 1/30)
    if (b.Tc < minTc) { minTc = b.Tc; tmin = i/30 }
    if ([5, 15, 30, 60, 120, 240].includes(i/30)) rec('+' + i/30 + 's')
  }
  console.log('\n## ' + label + ` (afterdrop: core min ${minTc.toFixed(2)} at +${tmin.toFixed(0)}s)\n` + rows.join('\n'))
}
//cool('Winter: 2C hole 15s, then -16C wind 3m/s, naked', 15, 2, -16, 3, 0)
//cool('Winter: 2C hole 15s, then -16C, towel (0.5clo)', 15, 2, -16, 3, 0.08)
//cool('Winter: 2C hole 60s, towel', 60, 2, -16, 3, 0.08)
//cool('Winter: 2C hole 60s, towel, drunk .6', 60, 2, -16, 3, 0.08, {alc:0.6})
//cool('Summer: 18C lake 30s then 21C calm', 30, 18, 21, 0.5, 0)
//cool('Autumn: 7C creek 20s then 0C wind 2, towel', 20, 7, 0, 2, 0.08)
//cool('Summer: no plunge, porch 21C', 0, 18, 21, 0.5, 0)
// time to exposure strain 0.96 in water
//for (const [wt,o] of [[2,{}],[2,{coldA:1}],[7,{}],[18,{}]]) { const b = body(o); let t=0; while(b.strain<0.96 && t<900){ step(b,{mode:'water',T:wt,h:300,M:200},1/30); t+=1/30 } console.log('swim',wt,'C',JSON.stringify(o),'strain .96 at',t.toFixed(0),'s game, Tc',b.Tc.toFixed(2)) }
console.log('water | plunge s | exit warmth | rebound peak (t) | warmth +120s | core min | strain +120s   [then -16C w3 towel / 0C w2 towel / 21C calm]')
for (const [wt, air, wind, R] of [[2,-16,3,0.08],[7,0,2,0.08],[18,21,0.5,0]]) for (const ps of [5,15,30,60,90]) {
  const b = body(); while (b.Tc < 38.2) step(b, sauna(85,25), 1/30)
  for (let i=0;i<ps*30;i++) step(b,{mode:'water',T:wt,h:300,M:90},1/30)
  const exitW = b.warmth; let peak = exitW, tp=0, minTc=b.Tc
  for (let i=1;i<=120*30;i++){ step(b,{mode:'air',T:air,rho:4,hc:3+6*Math.sqrt(wind),Tr:air,M:70,Rcl:R},1/30); if(b.warmth>peak){peak=b.warmth;tp=i/30} minTc=Math.min(minTc,b.Tc) }
  console.log(wt+'C', String(ps).padStart(3), (exitW*100).toFixed(0)+'%', (peak*100).toFixed(0)+'% ('+tp.toFixed(0)+'s)', (b.warmth*100).toFixed(0)+'%', minTc.toFixed(2), b.strain.toFixed(2))
}
// drunk vs sober perceived warmth while heating at 90 dry: warmth at 60s
for (const alc of [0,0.6]) { const b=body({alc}); for(let i=0;i<60*30;i++) step(b,sauna(90,7),1/30); console.log('alc',alc,'warmth@60s',(b.warmth*100).toFixed(0)+'%','Tc',b.Tc.toFixed(2),'Ts',b.Ts.toFixed(1)) }
