'use strict'

// Film a continuous sheet. A close-up is a smaller drawing on the sheet,
// not a larger bitmap. All coordinates, including the paper grain, are world units.
const clamp = x => Math.min(1, Math.max(0, x))
function smooth(x) {
  x=clamp(x)
  return clamp(x*x*x*(x*(x*6-15)+10))
}
const mix = (a,b,u) => a+(b-a)*u
function plan(scenes,wide) {
  const W=wide?1920:1080,H=wide?1080:1920, columns=wide?3:2
  const stations=[],moves=[]
  const length = i => scenes[i].end-scenes[i].start
  for(const [i,s] of scenes.entries()) {
    const row=Math.floor(i/columns), col=i%columns
    const prev=stations.at(-1), overview=i>0 && s.camera==='overview' && s.layout==='end' && i===scenes.length-1
    const mode=!s.camera||s.camera==='auto' ? ['pull','push','pan'][i%3]
      : s.camera==='overview'&&!overview ? 'pull' : s.camera
    const size=!prev?1:mode==='pan'?prev.size:mode==='push'?Math.max(.63,prev.size*.73):Math.min(1.13,prev.size*1.35)
    const station={x:(row%2?columns-1-col:col)*W*1.1,y:0,size,overview,mode}
    const view={x:station.x,y:station.y,z:1/size}
    station.view=view
    stations.push(station)
  }
  function positionOverview(i) {
      const view=stations[i].view,prev=stations[i-1]
      // Frame the most recent diagrams above a screen-space conclusion.
      const last=stations.slice(Math.max(0,i-6),i)
      const extent=(axis,d,side)=>Math.max(...last.map(n=>side*n[axis]+d*n.size))
      const x0=-extent('x',.46*W,-1), x1=extent('x',.46*W,1)
      const y0=-extent('y',wide?420:580,-1), y1=extent('y',wide?420:580,1)
      view.z=Math.min(.91*W/(x1-x0),(wide?.46:.39)*H/(y1-y0),.65/prev.size)
      view.x=(x0+x1)/2; view.y=(y0+y1)/2+ (wide?.134:.124)*H/view.z
  }
  // A row of magnified insets needs less physical paper. Space neighbouring
  // rows by their actual bounds so a vertical pan never crosses an empty page.
  let previous=0,y=0
  for(let i=0;i<stations.length;i+=columns) {
    const row=stations.slice(i,i+columns).filter(n=>!n.overview)
    if(!row.length)continue
    const scale=Math.max(...row.map(n=>n.size))
    if(i)y+=H*((wide?.56:.48)*Math.max(previous,scale)+(wide?.48:.45)*Math.min(previous,scale))
    for(const n of row)n.y=n.view.y=y
    previous=scale
  }
  for(let i=1;i<scenes.length;i++) {
    const {view,overview,mode}=stations[i]
    if(overview)positionOverview(i)
    const start=scenes[i].start-Math.min(length(i-1)*.25,overview?.61:.54)
    const end=scenes[i].start+Math.min(length(i)*.35,overview?1.12:.72)
    moves.push({start,end,from:stations[i-1].view,to:view,mode})
  }
  function at(t) {
    for(const [i,m] of moves.entries()) {
      if(t<=m.start) return {...m.from,index:i}
      if(t<m.end) {
        const f=(t-m.start)/(m.end-m.start), u=smooth(f), a=m.from,b=m.to
        const lift=['pan','overview'].includes(m.mode)?0:.39*Math.sin(Math.PI*f)**2
        const z=2**(mix(Math.log2(a.z),Math.log2(b.z),u)-lift)
        // The last subject stays on screen as earlier subjects re-enter the frame.
        const position=m.mode==='overview'?u*b.z/z:u
        return {x:mix(a.x,b.x,position),y:mix(a.y,b.y,position),z,index:i+u}
      }
    }
    return {...stations.at(-1).view,index:stations.length-1}
  }
  return {W,H,stations,moves,at}
}
function gridState(s,t) {
  const {cols,rows,factor=2}=s.grid, d=s.end-s.start
  const first=Math.min(s.hit,d*.56)
  const second=Math.min(s.secondHit??first+Math.min(1.35,d*.25),d*.79)
  const h=smooth((t-first)/Math.min(1.17,(second-first)*.8))
  const v=smooth((t-second)/Math.min(1.08,(d-second)*.68))
  const x=cols*(v>=1?factor:1),y=rows*(h>=1?factor:1)
  return {h,v,x,y,total:x*y}
}
function bars(s,t) {
  const {values}=s.chart,max=Math.max(...values), n=values.length,d=s.end-s.start
  const begin=Math.min(.46,d*.1),end=Math.min(d*.75,Math.max(d*.36,s.hit))
  return values.map((value,i)=>{
    const start=mix(begin,end,i/(n-1))
    const progress=smooth((t-start)/Math.min(.94,d*.19))
    return {value,progress,height:(value/max)*progress}
  })
}
module.exports={plan,gridState,bars,clamp,smooth,mix}
