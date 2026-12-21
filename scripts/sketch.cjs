'use strict'
const { createCanvas, GlobalFonts, loadImage } = require('@napi-rs/canvas')
const path = require('node:path')
const drawInk = require('./ink-process.cjs')
const ink='#362f27', accent='#b75d34', sand='#ebbc72', light='#fff8e9', muted='#776958', tea='#42716b'
const clamp = x => Math.max(0, Math.min(1,x))
const smooth = x => clamp(x)**2*(3-2*clamp(x))
const ease = x => 1-(1-clamp(x))**3
const tau = Math.PI*2
const no = n => String(n).padStart(2,'0')
const clock = t => no(Math.floor(t/60))+':'+no(Math.floor(t)%60)
function paper(w,h) {
  const page=createCanvas(w,h),g=page.getContext('2d')
  const wash=g.createRadialGradient(.48*w,.41*h,.03*h,.49*w,.49*h,.78*Math.max(w,h))
  wash.addColorStop(0,'#fcf7ed');wash.addColorStop(.67,'#f5eddf');wash.addColorStop(1,'#e7d8c3')
  g.fillStyle=wash;g.fillRect(0,0,w,h)
  let seed=127
  const hash=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const pixels=g.getImageData(0,0,w,h)
  for(let i=0;i<pixels.data.length;i+=4) {
    const d=(hash()+hash()-1)*8
    for(let k=0;k<3;k++)pixels.data[i+k]+=d
  }
  g.putImageData(pixels,0,0)
  for(let i=0;i<w*h/165;i++) {
    g.fillStyle=i%2?'#835b2910':'#fffdf534'
    g.fillRect(hash()*w,hash()*h,hash()*2+.4,hash()+.4)
  }
  return page
}

async function renderer(project,width=1080) {
  const wide=project.orientation==='landscape'
  const W=wide?1920:1080,H=wide?1080:1920,height=width*H/W
  const out=createCanvas(width,height), g=out.getContext('2d'), stock=paper(width,height)
  const custom=new Map()
  for(const s of project.scenes) for(const key of [s.object,s.second])
    if(key && path.isAbsolute(key) && !custom.has(key)) custom.set(key,await loadImage(key))
  const serif='InkSong', sans='InkHei'
  for(const [name,file] of [[serif,'Serif'],[sans,'Sans']]) {
    const font=path.resolve(__dirname,'..','assets',file+'.otf')
    if(!GlobalFonts.registerFromPath(font,name))throw Error('无法加载手绘版字体 '+file)
  }
  // All illustration coordinates are relative to an 800 × 640 paper aperture.
  function group(x,y,scale,deg,fn) {
    g.save();g.translate(x,y);g.scale(scale,scale);g.rotate(deg*Math.PI/180);fn();g.restore()
  }
  function opacity(value,fn) {
    if(value<=0)return
    g.save();g.globalAlpha*=clamp(value);fn();g.restore()
  }
  function paint(fill,color=ink,weight=3) {
    if(fill){g.fillStyle=fill;g.fill()}
    if(color&&weight){g.strokeStyle=color;g.lineWidth=weight;g.stroke()}
  }
  function line(points,color=ink,weight=3,fill) {
    g.beginPath();g.moveTo(...points[0])
    for(const a of points.slice(1)){
      if(a.length===6)g.bezierCurveTo(...a)
      else if(a.length===4)g.quadraticCurveTo(...a)
      else g.lineTo(...a)
    }
    if(fill)g.closePath()
    paint(fill,color,weight)
  }
  function box(x,y,w,h,fill,edge=ink,weight=3) {
    line([[x,y],[x+w*.43,y-1.6,x+w,y+.6],[x+w+1,y+h*.54,x+w-1,y+h],[x+w*.5,y+h+1.8,x+.6,y+h-1],[x-1.4,y+h*.25,x,y]],edge,weight,fill)
  }
  function dot(x,y,r,fill,edge=null,weight=2) {
    g.beginPath();g.arc(x,y,r,0,tau);paint(fill,edge,weight)
  }
  function font(n,f=sans){g.font=n+'px '+f}
  function measure(s,n,f=sans){font(n,f);return g.measureText(s).width}
  function label(s,x,base,px,max,fill=ink,f=sans,align='left') {
    if(!s)return
    font(Math.min(px,px*max/Math.max(1,measure(s,px,f))),f)
    g.textAlign=align;g.textBaseline='alphabetic';g.fillStyle=fill;g.fillText(s,x,base)
  }
  function rule(x,y,len,progress,color=accent,weight=4) {
    const d=len*ease(progress)
    if(d>0)line([[x,y],[x+d*.33,y+2.7,x+d*.52,y-2.9,x+d,y+.8]],color,weight)
  }
  function thing(s,name,x,y,w,t,theta=0,decorated=true,delay=0) {
    if(!name||w<.1)return
    group(x,y,w/280,theta,()=>{
      if(custom.has(name)) {
        const a=custom.get(name),k=264/Math.max(a.width,a.height)
        g.drawImage(a,-a.width*k/2,-a.height*k/2,a.width*k,a.height*k)
      } else {
        const span=Math.min(1.15,Math.max(.01,(s.end-s.start-delay)*.76))
        drawInk(g,name,t,s.ink,clamp((t-delay)/span),decorated)
      }
    })
  }
  function glow(x,y,r,color) {
    const grad=g.createRadialGradient(x,y,1,x,y,r)
    grad.addColorStop(0,color+'64');grad.addColorStop(1,color+'00')
    dot(x,y,r,grad)
  }
  function hills(x,y,w,h,p,night) {
    const colors=night?['#405b74','#233750','#18283e']:['#e9c58f','#d89c67','#678882']
    const profiles=[
      [[-.15,.6],[.14,.18,.26,.08,.51,.5],[.7,.76,.87,.07,1.15,.21]],
      [[-.15,.36],[.12,.2,.29,.86,.61,.53],[.89,.23,1,.6,1.15,.5]],
      [[-.15,.72],[.18,.38,.32,1,.6,.77],[.71,.66,.97,.64,1.15,.42]]]
    for(const [i,row] of profiles.entries()){
      const dx=(p-.5)*(i+1)*25
      const points=row.map(pt=>pt.map((v,k)=>k%2?y+v*h:x+v*w-dx))
      line([...points,[x+w*1.21,y+h+2],[x-w*.2,y+h+2]],null,0,colors[i])
    }
  }
  function cloud(x,y,k){
    group(x,y,k,0,()=>line([[-57,14],[-71,0,-49,-13,-31,-10],[-29,-34,11,-46,24,-14],[40,-20,51,-11,53,-3],[72,-2,76,13,56,14],[0,16,-57,14]],'#977c60',2.4,'#fffaed'))
  }
  function pine(x,y,k){
    group(x,y,k,0,()=>{
      line([[0,5],[1,-93]],ink,3.8)
      for(let j=0;j<3;j++){
        const s=20+j*7,b=-53+21*j
        line([[-s,b],[0,b-45],[s,b+1],[0,b-6],[-s,b]],'#293e3a',2.7,'#406760')
      }
    })
  }
  function trail(curve,p) {
    for(let i=0;i<=Math.floor(p*115);i+=2) {
      const [x,y]=curve(i/115),[u,v]=curve((i+1)/115)
      line([[x,y],[u,v]],'#744f36',2.8)
    }
  }
  function sky(s,t,p) {
    // At three different depths, clouds, folded paper and hills cross the frame.
    const grd=g.createLinearGradient(0,0,0,610)
    grd.addColorStop(0,'#f7e6cc');grd.addColorStop(.77,'#fff6df')
    g.fillStyle=grd;g.fillRect(0,0,800,640)
    glow(619,153,149,'#f3bb64')
    dot(619,153,69,sand,ink,3)
    for(let j=0;j<12;j++){
      const a=j*tau/12+.065*t,k=93+5*Math.sin(j+2*t)
      line([[619+83*Math.cos(a),153+83*Math.sin(a)],[619+k*Math.cos(a),153+k*Math.sin(a)]],accent,2.4)
    }
    cloud(128+p*26,120,1.12);cloud(357+53*p,176,.65);cloud(665-42*p,221,.83)
    hills(0,368,800,272,p,false)
    for(let i=0;i<5;i++)pine(55+i*32-43*p,665,1.1+.63*Math.sin(i+3)**2)
    for(let i=0;i<3;i++)pine(735+i*40-43*p,652,1.34+.42*Math.cos(i*4))
    const pathAt=u=>[44+619*u,416-147*u-62*Math.sin(u*tau+.3)]
    const now=.35+.55*p,[x,y]=pathAt(now)
    trail(pathAt,now-.12)
    thing(s,s.object,x,y,259,t,6+Math.sin(5.3*p)*9,false)
  }
  function windowView(s,t,p) {
    const gx=242,gy=50,bw=460,bh=435
    box(gx-17,gy-17,bw+34,bh+37,'#e8c89f',ink,4)
    g.save();g.beginPath();g.rect(gx,gy,bw,bh);g.clip()
    const shade=g.createLinearGradient(0,gy,0,gy+bh)
    shade.addColorStop(0,'#17243e');shade.addColorStop(.68,'#345171');shade.addColorStop(1,'#9b9282')
    g.fillStyle=shade;g.fillRect(gx,gy,bw,bh)
    for(let j=0;j<43;j++){
      const x=gx+(j*73)%bw,y=gy+(j*j*37)%244
      opacity(.64+.32*Math.sin(2.8*t+j),()=>dot(x,y,1+j%3*.65,'#fff5ce'))
    }
    glow(584,157,120,'#ebc578')
    // Crescent, following a single unbroken ink outline.
    line([[590,101],[519,98,507,193,571,213],[601,223,632,201,639,175],[593,201,549,142,590,101]],'#271e17',2.5,'#ffdc87')
    hills(gx,gy+259,bw,bh-259,p,true)
    g.restore()
    box(gx,gy,bw,bh,null,ink,5)
    box(gx+bw/2-5,gy,10,bh,'#ae805e')
    box(gx,gy+bh*.52, bw,9,'#b88d5a')
    box(gx-38,gy+bh, bw+74,22,'#bb835a')
    line([[0,560],[251,557,800,563]],ink,3)
    thing(s,'books',134,491,181,t,-3)
    const pathAt=u=>[90+577*u,422-140*Math.sin(u*Math.PI)-45*u]
    const now=.16+.72*smooth(p),[x,y]=pathAt(now)
    trail(pathAt,now-.11)
    thing(s,s.object,x,y,208,t,-4+27*p,false)
  }
  function bookScene(s,t,p,open) {
    const lift=open?smooth(p*1.32):1-smooth(p*1.32)
    const leaf=(side,amount,color)=>{
      group(400,470,1,0,()=>{
        g.scale(side,1)
        const d=303*amount
        line([[0,39],[d*.55,-34,d,13],[d-28,-118],[d*.54,-170,0,-73],[0,39]],ink,3.8,color)
        if(amount>.38)for(let k=0;k<4;k++){
          const y=-73+k*22
          line([[d*.17,y+2],[d*.48,y-42,d*.82,y-23]],'#baa586',2.8)
        }
      })
    }
    const a=88+27*Math.sin(1.7*t)
    glow(400,264,248,'#edc781')
    if(open){
      for(let j=0;j<9;j++){
        const rot=(j+1)*Math.PI/10,x=Math.cos(rot),y=Math.sin(rot)
        opacity(smooth(p*2),()=>line([[400+x*(184+a*.3),335-y*(169+a*.35)],[400+x*259,335-y*264]],'#bb7747',3.3))
      }
    } else {
      for(let j=0;j<3;j++) {
        const x=150+j*240,y=105+38*Math.sin(1+j*2)
        group(x,y,1,t*9,()=>{
          line([[-11,0],[11,0]],accent,2.8);line([[0,-12],[0,12]],accent,2.8)
        })
      }
    }
    line([[70,564],[382,562,735,567]],'#a9997c',2)
    line([[66,486],[331,496],[400,529],[467,502],[727,484],[730,530],[473,553],[400,565],[338,550],[70,531]],ink,4,tea)
    line([[82,479],[402,496],[714,481],[711,518],[400,548],[83,519]],ink,3,'#e5bf88')
    for(let z=0;z<3;z++){
      line([[84,490+z*9],[310,505+z*9,398,536+z*3],[479,515+z*6,712,488+z*10]],'#98724c',2)
    }
    leaf(-1,1,'#fdf5db');leaf(1,1,'#fff8e9')
    line([[332,483],[353,487],[348,581],[337,566],[323,577]],ink,2.8,'#ce6944')
    const page=smooth((p-.25)/.54)
    group(400,428,1,0,()=>{
      const k=open?page:1-page,dx=265*Math.cos(k*Math.PI),dy=139*Math.sin(k*Math.PI)
      line([[0,77],[dx*.5,4-dy,dx,42-dy],[dx*.86,-61-dy],[dx*.38,-131-dy,0,-34]],ink,3.4,'#fff5dd')
    })
    const folded=smooth(lift*4)
    thing(s,s.object,458+26*lift,415-226*lift,117+63*folded+118*lift,t,-12+10*lift,false)
    opacity(1-folded,()=>leaf(1,1,'#fff7e2'))
  }

  function plain(s,t,p) {
    if(s.layout==='duel'){
      line([[400,101],[397,356,402,564]],'#c5b39a',2)
      thing(s,s.object,203,288,310,t)
      opacity(ease((p-.12)/.24),()=>thing(s,s.second,599,288,310,t,0,true,.12*(s.end-s.start)))
      for(const [x,text] of [[203,s.left],[599,s.right]])label(text,x,515,37,342,ink,sans,'center')
      dot(400,288,34,light,ink,2.7)
      label(s.sub?'→':'／',400,300,35,48,accent,serif,'center')
    } else if(s.layout==='document'&&s.rows?.length) {
      group(385,314,1,-2,()=>{
        box(-260,-242,530,501,'#decfb3')
        box(-277,-258,535,504,'#fffaed')
        box(-82,-277,142,40,'#e1c4979e',null,0)
        line([[-231,-174],[214,-172]],muted,2)
        s.rows.forEach((v,j)=>{
          let a=ease((t-.18-j*.29)/.42),y=-84+79*j
          opacity(a,()=>{
            label(no(j+1),-231,y,22,44,accent)
            label(v,-173,y,36,397,ink,sans)
            if(j===s.rows.length-1)rule(-171,y+16,Math.min(390,measure(v,36)),a)
          })
        })
      })
      thing(s,s.object,644,505,224,t,6)
    } else {
      glow(404,331,264,'#f3d9a8')
      line([[98,501],[319,496,505,504,706,498]],'#867862',2)
      if(s.second){
        opacity(ease((t-.21)/.4),()=>thing(s,s.second,556,362,322,t,5,true,.21))
        thing(s,s.object,270,321,388,t,-4)
      } else {
        thing(s,s.object,400,310,429,t)
      }
      for(let j=0;j<3;j++){
        const a=-1.24+j*.32,x=Math.cos(a),y=Math.sin(a)
        opacity(smooth((p-.12)/.21),()=>line([[538+x*71,187+y*71],[538+x*107,187+y*107]],accent,4))
      }
    }
  }
  function illustrate(s,t,p) {
    const k=wide?.973:1.04
    group(wide?1017:106,wide?193:739,k,0,()=>{
      const setting=s.setting||'plain'
      g.save();g.beginPath();g.rect(0,0,800,640);g.clip()
      g.fillStyle='#fffbec64';g.fillRect(0,0,800,640)
      switch(setting) {
        case 'sky':sky(s,t,p);break
        case 'window':windowView(s,t,p);break
        case 'book':case 'open':bookScene(s,t,p,setting==='open');break
        default:plain(s,t,p)
      }
      g.restore()
      box(0,0,800,640,null,ink,3.8)
      if(s.stamp){
        const a=ease((t-s.hit)/.32)
        opacity(a,()=>group(622,536+(1-a)*10,1,-4,()=>{
          box(-141,-37,282,76,'#fff8e9',accent,3)
          label(s.stamp,0,14,39,257,accent,serif,'center')
        }))
      }
    })
  }
  function linesOf(text,px,limit,face,maxLines) {
    const result=[]
    for(let line of text.split('\n')){
      line=line.trim()
      while(line){
        if(measure(line,px,face)<=limit){result.push(line);break}
        const chars=[...line]
        let n=1
        while(n<chars.length&&measure(chars.slice(0,n+1).join(''),px,face)<=limit)n++
        // Prefer breathing points and avoid a single orphan at the end.
        const lower=Math.floor(n*.48)
        const rest=chars.length-n
        if(rest<=2&&n>4)n-=2
        for(let i=n;i>lower;i--){
          if(/[。！，？、：； \-]/u.test(chars[i-1])){n=i;break}
        }
        while(n<chars.length&&/[。！，？、：；）”]/u.test(chars[n]))n++
        result.push(chars.slice(0,n).join('').trim())
        line=chars.slice(n).join('').trim()
      }
    }
    if(result.length>maxLines) {
      const parts=[...text.replaceAll('\n','')]
      const step=Math.ceil(parts.length/maxLines)
      return Array.from({length:maxLines},(_,i)=>parts.slice(i*step,(i+1)*step).join('')).filter(Boolean)
    }
    return result
  }
  const clean=str=>str.replace(/[\s，。？！：、；,.!?"“”]/gu,'')
  function lettered(row,x,y,n,max,focus,progress) {
    const px=Math.min(n,n*max/Math.max(1,measure(row,n,serif)))
    const at=focus?row.indexOf(focus):-1
    if(at===-1){
      label(row,x,y,px,max,ink,serif);return
    }
    const before=row.slice(0,at),after=row.slice(at+focus.length)
    const start=x+measure(before,px,serif),w=measure(focus,px,serif)
    label(before,x,y,px,max,ink,serif)
    label(focus,start,y,px,max,accent,serif)
    label(after,start+w,y,px,max,ink,serif)
    rule(start-2,y+px*.22,w+3,progress,'#c58148',4.4)
  }
  function appear(row,x,y,px,w,t,color=ink) {
    const a=clamp(t/.37)
    if(!a)return
    g.save()
    g.beginPath();g.rect(x-4,y-px*1.28,(w+8)*ease(a),px*1.66);g.clip()
    opacity(Math.min(1,a*3),()=>label(row,x,y+6*(1-ease(a)),px,w,color))
    g.restore()
  }
  const total=project.scenes.at(-1).end
  const plans=project.scenes.map(s=>{
    const cues=project.cues.slice(s.from-1,s.to)
    const one=cues.length===1
    const literal=s.heading.replaceAll('\n','')
    const phrase=cues[0].text
    const prefix=one && phrase.endsWith(literal)?phrase.slice(0,phrase.length-literal.length):''
    const exact=clean(phrase)===clean(literal)
    const span=wide?826:844
    let px=s.layout==='cover'?111:94
    if(!s.heading.includes('\n')&&[...literal].length===9)px=91
    const rows=linesOf(s.heading,px,span,serif,3)
    const headingAt=prefix?Math.min((s.end-s.start)*.52,(s.end-s.start)*[...prefix].length/[...phrase].length*.84):0
    return {cues,prefix,exact,rows,px,span,headingAt}
  })
  function typeset(s,i,now,t,cover) {
    const {cues,prefix,exact,rows,px,span,headingAt}=plans[i]
    const x=wide?116:106
    const startY=wide?257:307
    const color='#976343'
    const tag=s.tag || (s.layout==='quote'?'引文':s.layout==='end'?'尾声':'')
    const num=no(i+1)
    dot(x+7,startY-9,6.6,'#cf8347')
    label(num,x+29,startY,25,61,color)
    const tagWidth=Math.min(415,measure(tag,27))
    label(tag,x+96,startY,27,415,color)
    if(s.en){
      const offset=tag?tagWidth+134:95
      label(s.en.toUpperCase().split('').join('\u200a'),x+offset,startY-1,21,span-offset,muted)
    }
    const before=prefix||''
    const step=rows.length>2?92:px*1.25
    const firstY=startY+(before?rows.length>2?173:230:rows.length===1?184:rows.length===2?161:97)
    if(before&&!cover)appear(before,x,startY+(rows.length>2?61:97),rows.length>2?36:49,span,now)
    if(before&&cover)label(before,x,startY+(rows.length>2?61:97),rows.length>2?36:49,span,ink)
    let delay=headingAt
    for(const [n,row] of rows.entries()){
      const y=firstY+step*n
      const wait=cover?0:delay
      const reveal=cover||i===0&&n===0?1:ease((now-wait)/.37)
      opacity(reveal,()=>{
        lettered(row,x,y+10*(1-reveal),rows.length>2?81:px,span,s.focus,cover?1:(now-wait-.24)/.54)
        if(!s.focus&&n===rows.length-1)rule(x,y+30,106,cover?1:(now-wait-.28)/.48,'#ba7245',4)
      })
      delay+=exact?Math.min(.94,(s.end-s.start)*row.length/s.heading.length*.76):.13
    }
    const last=firstY+(rows.length-1)*step
    const cue=cues.find(c=>t>=c.start&&t<c.end)
    let body=''
    if(!cover&&cue && !(cue===cues[0]&&(before||exact)))body=cue.text
    if(s.sub && !body)body=s.sub
    if(body) {
      const lines=linesOf(body,47,span,sans,3)
      const room=(wide?878:709)-last-34
      const textPx=Math.min(47,Math.max(23,room/(lines.length*1.31)))
      lines.forEach((str,k)=>{
        const base=last+32+textPx*(k*1.29+1)
        if(cover)label(str,x,base,textPx,span,muted)
        else appear(str,x,base,textPx,span,t-(cue?.start??s.start)-k*.085,ink)
      })
    }
    if(s.source)label(s.source,x,wide?906:1492,27,span,muted)
  }
  function margins(s,i,t,cover) {
    const x=wide?91:87,end=W-x
    const y=wide?84:147
    const footer=wide?1000:1616
    const chapter=no(i+1)+'   /   '+no(project.scenes.length)
    label(project.title.replaceAll('\n',''),x,y,wide?29:30,end-x-207,ink,serif)
    label(chapter,end,y,24,151,muted,sans,'right')
    line([[x,y+29],[end,y+29]],'#c9bba5',1.45)
    const u=cover?.12:clamp(t/total)
    rule(x,y+29,Math.max(35,(end-x)*u),1,'#ae653d',3)
    if(!cover) {
      label(clock(t)+'   /   '+clock(total),end,footer,22,230,muted,sans,'right')
      const count=project.scenes.length
      if(count<=24) {
        for(let n=0;n<count;n++) dot(x+5+n*24,footer-8,n===i?6:3.7,n===i?accent:'#c9bda9')
      } else line([[x,footer-8],[x+124,footer-8]],accent,2)
    }
  }
  return (time,cover=false)=>{
    const i=cover?0:Math.max(0,project.scenes.findLastIndex(s=>time>=s.start))
    const s=project.scenes[i],duration=Math.max(.03,s.end-s.start)
    const now=cover?duration*.55:time-s.start
    const p=clamp(now/duration)
    g.save();g.drawImage(stock,0,0);g.scale(width/W,width/W)
    g.lineJoin='round';g.lineCap='round'
    margins(s,i,time,cover)
    const fadeIn=cover||!i?1:.18+.82*ease(now/.24)
    const fadeOut=cover||i===project.scenes.length-1?1:.18+.82*smooth((duration-now)/.17)
    opacity(fadeIn*fadeOut,()=>{
      typeset(s,i,now,time,cover)
      illustrate(cover && s.ink ? {...s,ink:undefined} : s,now,p)
    })
    g.restore()
    return out
  }
}
module.exports={renderer}
