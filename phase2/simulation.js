// Teaching models. Inputs are deliberately local and reproducible, never live measurements.
export function pv(hour,cloud){
 const elevation=Math.max(0,Math.sin((hour-6)*Math.PI/12))
 return 6*elevation**1.28*(1-.83*cloud)
}
export function grid(s,dt){
 const solar=pv(s.hour,s.cloud),delta=solar-s.load
 // 10 kWh usable capacity. 1 second corresponds to 2 simulated minutes.
 const hours=dt/30
 const battery=Math.sign(delta)*Math.min(2.5,Math.abs(delta),
  (delta>0?10-s.stored:s.stored)/Math.max(hours,1e-7))
 s.stored=Math.max(0,Math.min(10,s.stored+battery*hours))
 return {solar,battery,utility:s.load+battery-solar}
}
export function air(s,dt){
 const sun=pv(s.hour,0)/6*(s.solarGain??1)
 const fresh=s.fan?2.8:0,exchange=.24+s.window*3.7+fresh
 const pm=(.24*46+3.7*s.window*14+fresh*4)/exchange
 const target=23+sun*7.6+s.crowd*.25-s.window*1.9-fresh*.74
 // Accelerated convergence illustrates differences between settings.
 const speed=1-Math.exp(-dt*(.18+exchange*.088))
 s.temp+=(target-s.temp)*speed
 s.pm+=(pm+s.crowd*2.5/exchange-s.pm)*speed
 s.rh+=(63-2*exchange+s.crowd*.7-s.rh)*speed
 return exchange
}
