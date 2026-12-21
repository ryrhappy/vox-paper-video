'use strict'
const {createCanvas,loadImage,GlobalFonts}=require('@napi-rs/canvas')
const {sheets}=require('./project.cjs')
const path=require('node:path')
const asset=name=>path.resolve(__dirname,'..','assets',name)
const ink='#16181C',paper='#F6F1DF',blue='#163FBF',gold='#FFCF18',red='#D62E1D'
const palette={blue:[blue,paper,gold],gold:[gold,ink,blue],ink:[ink,paper,gold],cream:[paper,ink,blue],red:[red,paper,gold]}
const tau=Math.PI*2, sin=Math.sin, cos=Math.cos
const clip=x=>Math.min(1,Math.max(0,x))
const ease=x=>1-(1-clip(x))**3
const pop=x=>1+2.35*(clip(x)-1)**3+1.35*(clip(x)-1)**2
const rng=seed=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
function torn(g,x,y,w,h,fill,seed=82,rough=4) {
  const rand=rng(seed)
  g.beginPath();g.moveTo(x,y)
  for(let i=0;i<w;i+=7)g.lineTo(x+i,y+rough*(rand()-.5+sin(i/33)*.22))
  g.lineTo(x+w,y)
  for(let i=0;i<h;i+=6)g.lineTo(x+w+(rand()-.5)*rough,y+i)
  for(let i=w;i>=0;i-=7)g.lineTo(x+i,y+h+rough*(rand()-.5+sin(i/52)*.36))
  g.lineTo(x,y+h);g.closePath();g.fillStyle=fill;g.fill()
}
function dots(g,x,y,sx,sy,r,col) {
  g.fillStyle=col;g.beginPath()
  for(let i=0;i<sx;i+=16) for(let j=0;j<sy;j+=16) {
    let v=1-(i/sx)**2-(j/sy)**2
    if(v>.01){g.moveTo(x+i+r*v,y+j);g.arc(x+i,y+j,r*v,0,tau)}
  }
  g.fill()
}
function stock(theme,width) {
  const c=createCanvas(width,width*16/9),g=c.getContext('2d')
  g.scale(width/1080,width/1080)
  const [bg,fg,accent]=palette[theme],rand=rng(24)
  g.fillStyle=bg;g.fillRect(0,0,1080,1920)
  g.globalAlpha=.16;dots(g,0,0,670,370,7,fg)
  g.translate(1080,1530);g.rotate(Math.PI);dots(g,0,0,510,990,7,fg)
  g.rotate(-Math.PI);g.translate(-1080,-1530)
  g.globalAlpha=.1;g.fillStyle=fg
  for(let i=0;i<30;i++)g.fillRect(rand()*1080,0,rand()*1.7,1920)
  g.globalAlpha=1
  g.save();g.translate(-110,1690);g.rotate(-.093)
  torn(g,0,0,1400,600,'#fffdf4',133,44)
  torn(g,0,20,1400,600,theme==='ink'?blue:ink,123,36)
  g.translate(0,109);g.rotate(.195)
  torn(g,0,-94,1500,440,accent,12,22)
  g.globalAlpha=.32;dots(g,40,-62,850,370,5,ink);g.restore()
  // Scanned paper grain is baked once for each stock, never flickered per frame.
  const pixels=g.getImageData(0,0,c.width,c.height)
  for(let k=0;k<pixels.data.length;k+=4){
    let delta=(rand()+rand()-1)*21+(rand()<.003?(rand()-.5)*158:0)
    for(let i=0;i<3;i++) pixels.data[k+i]+=delta
  }
  g.putImageData(pixels,0,0)
  return c
}
async function sprites(project) {
  const map=new Map()
  for(const [sheet,names] of Object.entries(sheets)){
    const a=await loadImage(asset(sheet+'.png'))
    const yy=sheet==='world'?[0,411,833,1254]:[0,418,836,1254]
    names.split(' ').forEach((name,n)=>{
      let y=yy[Math.floor(n/3)],h=yy[Math.floor(n/3)+1]-y
      const x=(n%3)*418
      const c=createCanvas(418,h),g=c.getContext('2d')
      g.drawImage(a,x,y,418,h,0,0,418,h)
      map.set(name,c)
    })
  }
  for(const s of project.scenes) for(const key of [s.object,s.second,...(s.parts||[]).map(part=>part.object)])
    if(key&&!map.has(key)) map.set(key,await loadImage(key))
  return map
}
async function renderer(project,width=1080) {
  const c=createCanvas(width,width*16/9),g=c.getContext('2d'),sp=await sprites(project),stocks=new Map()
  GlobalFonts.registerFromPath(asset('Black.otf'),'Headline')
  g.imageSmoothingEnabled=true
  function group(x,y,deg,scale,fn){
    if(scale<.001)return
    g.save();g.translate(x,y);g.rotate(deg*Math.PI/180);g.scale(scale,scale);fn();g.restore()
  }
  function line(points,color,weight=6){
    g.beginPath();g.lineWidth=weight;g.lineJoin='round';g.lineCap='round';g.strokeStyle=color
    for(const [i,p] of points.entries()) i?g.lineTo(...p):g.moveTo(...p)
    g.stroke()
  }
  function size(str,font,maxw) {
    g.font=font+'px Headline'
    const w=g.measureText(str).width
    return Math.min(font,font*maxw/Math.max(1,w))
  }
  function type(str,x,y,sz,maxw,color,align='center'){
    if(!str)return
    const px=size(str,sz,maxw)
    g.font=px+'px Headline';g.textAlign=align;g.textBaseline='alphabetic'
    g.fillStyle=color;g.fillText(str,x,y+px*.35)
  }
  function strip(str,x,y,sz,maxw,bg,fg,deg=0,z=1){
    if(!str)return
    group(x,y,deg,z,()=>{
      const px=size(str,sz,maxw-52);g.font=px+'px Headline'
      const w=g.measureText(str).width+52,h=px*1.35+15
      torn(g,-w/2+6,-h/2+9,w,h,'#10100F4C',98,6)
      torn(g,-w/2,-h/2,w,h,bg,24,7)
      type(str,0,-1,px,w-38,fg)
    })
  }
  function sticker(name,x,y,width,deg,z=1){
    if(!name||z<.01)return
    group(x,y,deg,z,()=>{
      let a=sp.get(name),w=width*Math.min(1,a.width/a.height),h=w*a.height/a.width
      g.globalAlpha=.38;g.drawImage(a,-w/2+10,-h/2+16,w,h)
      g.globalAlpha=1;g.drawImage(a,-w/2,-h/2,w,h)
    })
  }
  function burst(x,y,r,color,t,n=19){
    group(x,y,t,1,()=>{
      g.beginPath()
      for(let j=0;j<n*2;j++){
        let a=j*tau/(n*2),d=r*(j%2?.58+.06*sin(j*3):.9+.1*sin(j*7.7))
        g.lineTo(d*cos(a),d*sin(a))
      }
      g.closePath();g.fillStyle=color;g.fill()
    })
  }
  function marker(x,y,w,color,u) {
    if(u<=0)return
    group(x,y,-1,1,()=>{
      for(let i=0;i<3;i++) line([[0,i*5],[w*u*.52,i*4-7],[w*u-10*i,i*7-1]],color,7-i)
    })
  }
  function rays(x,y,color,angle,z){
    group(x,y,angle,z,()=>{
      for(let i=-1;i<=1;i++)line([[cos(i*.47)*30,sin(i*.47)*30],[cos(i*.47)*(i===0?122:96),sin(i*.47)*(i===0?122:96)]],color,14)
    })
  }
  function stamp(label,x,y,w,t){
    if(t<0||!label)return
    group(x,y,-11,1+.6*(1-ease(t/.18)),()=>{
      const h=124
      torn(g,-w/2-9,-h/2-9,w+18,h+18,paper,34,8)
      g.lineWidth=9;g.strokeStyle=red;g.strokeRect(-w/2,-h/2,w,h)
      g.lineWidth=2;g.strokeRect(-w/2+9,-h/2+9,w-18,h-18)
      type(label,0,-1,79,w-34,red)
      const rand=rng(51);g.fillStyle='#FFFFFF9C'
      for(let n=0;n<390;n++)g.fillRect(rand()*w-w/2,rand()*h-h/2,rand()*6,rand()*3)
    })
  }
  function wrap(str,n=9) {
    const list=[]
    for(let s of str.split('\n')){
      if(!s)continue
      const score=t=>[...t].reduce((a,ch)=>a+(ch.charCodeAt(0)<128?.58:1),0)
      while(score(s)>n*1.16){
        const half=score(s)/Math.ceil(score(s)/n)
        let at=1
        while(at<s.length&&score(s.slice(0,at))<half)at++
        const pos=s.slice(0,at+2).search(/[，！。？、：； ](?=[^，！。？、：； ]*$)/)
        if(pos>=at-3&&pos>0)at=pos+1
        list.push(s.slice(0,at).trim());s=s.slice(at).trim()
      }
      if(s)list.push(s)
    }
    return list
  }
  function caption(cue,t){
    if(!cue)return
    const str=cue.text.replace(/[，。；：,]$/,'').replace(/([a-z])。$/i,'$1.')
    const arr=wrap(str,14),h=arr.length*76+32
    group(507,1465-(arr.length-1)*21+9*(1-ease((t-cue.start)/.09)),0,1,()=>{
      g.font='57px Headline'
      let w=Math.min(870,Math.max(...arr.map(x=>g.measureText(x).width))+60)
      g.fillStyle='#0F1012F9';g.fillRect(-w/2,-h/2,w,h)
      g.fillStyle=gold;g.fillRect(-w/2,-h/2,9,h)
      arr.forEach((s,i)=>type(s,4,(i-(arr.length-1)/2)*76-2,57,w-56,'#FFFFFF'))
    })
  }

  function draw(s,i,t,cover){
    const [bg,fg,accent]=palette[s.theme]
    if(!stocks.has(bg))stocks.set(bg,stock(s.theme,width))
    g.drawImage(stocks.get(bg),0,0,1080,1920)
    const time=cover?2.45:t-s.start, dur=s.end-s.start, p=cover?.56:clip(time/dur)
    const hit=cover?1:time-s.hit
    const bump=s.stamp&&hit>=0?Math.exp(-hit*18)*sin(hit*80)*16:0
    const u=time+i*12.23,bob=sin(u*2.7)*10
    const cut=Math.floor(time*12)/12
    const tone=s.theme==='gold'?blue:gold
    let labels=wrap(s.heading,10)
    if(labels.length>3) labels=[labels[0],labels[1],labels.slice(2).join('')]
    if(s.layout==='end'&&labels.length>2)labels=[labels[0],labels.slice(1).join('')]
    const z=delay=>pop((time-delay)/.39)
    const slide=delay=>(1-ease((time-delay)/.34))*740
    const badge=(x=92,y=213)=>{
      if(!s.tag)return
      g.font='42px Headline'
      let w=Math.min(725,g.measureText(s.tag).width+52)
      strip(s.tag,x+w/2,y,42,725,s.theme==='ink'?gold:ink,s.theme==='ink'?ink:paper,-2)
    }
    const header=(y=399)=>{
      let step=labels.length>1?123:0
      labels.forEach((v,j)=>type(v,507-(i===0?0:slide(j*.05)),y+j*step,labels.length>1?113:122,890,fg))
      if(labels.length===1)marker(164,y+90,683,accent,ease((time-.12)/.5))
    }
    group(529,848+bump,0,1+p*.04,()=>{
      g.translate(-529,-848)
      if(s.layout==='cover'){
        burst(522,1040,560,tone,-13+cut*5,18)
        burst(488,1023,490,red,-5-cut*4,17)
        if(s.second)sticker(s.second,760+sin(u*2)*16,1023+bob-(s.stamp?Math.max(0,1-Math.abs(hit)/.31)*-65+Math.max(0,1-Math.abs(hit+.34)/.35)*88:0),505,11-5*p,.84+.16*z(0))
        sticker(s.object,s.second?349:510,1094-bob-32*p,s.second?605:701,-12+sin(u*2)*4,(.78+.22*z(0))*(1+.04*Math.max(0,sin(u*9))))
        rays(606,881,ink,-29,1+.12*sin(16*cut))
        badge(87,218)
        const step=labels.length>=3?159:186
        labels.forEach((q,j)=>{
          let yy=414+(j-(labels.length-1)/2)*step+(labels.length>=3?88:74)
          let a=1-ease((time-j*.065+.08)/.37)
          if(j===1&&labels.length>=3)strip(q,531-a*28,yy,80,888,paper,ink,1.3)
          else group(532+a*50,yy,j===0?-3:-2,1-a*.09,()=>{
            type(q,6,9,147,918,ink);type(q,0,0,147,918,j===0?paper:tone)
          })
        })
        if(s.stamp)stamp(s.stamp,671,1248,428,hit)
      } else if(s.layout==='hero'){
        badge();header(labels.length>1?372:385)
        const cy=labels.length>1||s.sub?965:904

        group(490,cy,9*Math.floor(cut*4)/4,z(0),()=>{
          g.beginPath();g.arc(0,0,342+28*p,0,tau);g.fillStyle=accent;g.fill()
          for(let j=0;j<20;j++){
            const a=j*tau/20;line([[cos(a)*367,sin(a)*367],[cos(a)*(j%2?406:450),sin(a)*(j%2?406:450)]],accent,8)
          }
        })
        if(s.sub) strip(s.sub,488,547,55,842,ink,paper,-3,z(.12))
        const flying=['plane','rocket','train'].includes(s.object)
        const progress=flying?(p-.5)*313:sin(u*1.7)*20
        if(s.second)sticker(s.second,714+p*84,cy-136+bob,474,11+6*sin(u*1.2),z(.02))
        const lift=s.object==='gate'?-51*(1-ease((time-.65)/.71)):0
        sticker(s.object,(s.second?422:510)+progress,cy+22+bob-(flying?210*(p-.5):0),s.second?699:728,-7+8*p+lift,z(.07)*(1+.115*ease((p-.45)*2)))
        if(s.stamp)stamp(s.stamp,656,1175,445,hit)
      } else if(s.layout==='duel'){
        group(550,962,-1,1,()=>{
          torn(g,-735,-360,1490,748,paper,31,34)
          torn(g,-740,-345,1490,709,ink,36,24)
          group(-20,-380,4,1,()=>torn(g,0,0,799,812,paper,719,38))
        })
        badge();header(358)
        if(s.sub) strip(s.sub,490,497,49,840,bg===gold?ink:gold,bg===gold?paper:ink,1.3,z(.12))
        sticker(s.object,263-slide(0)+p*16,900+bob,449,-9+9*p)
        sticker(s.second,776+slide(Math.min(1.38,dur*.32))-p*18,892-bob,422,13-10*p)
        strip(s.left,265,1212,54,444,gold,ink,-3,z(.26))
        strip(s.right,754,1200,54,436,blue,paper,2,z(Math.min(1.52,dur*.34)))
        group(518,938,0,z(Math.min(.96,dur*.24)),()=>{burst(0,0,102,red,cut*7,13);type(s.sub?'→':'×',0,-5,87,135,paper)})
        if(!s.sub && s.stamp){
          const k=ease((time-.54)/.38)
          if(k>0) line([[137,909],[202,909+66*k],[202+144*k,975-171*k]],'#15D380',24)
        }
        if(s.stamp)stamp(s.stamp,732,988,363,hit)
      } else if(s.layout==='document'){
        badge()
        group(512,815+slide(0)-14*ease((p-.51)*2),-4+4*p,1+.065*ease((p-.51)*2),()=>{
          torn(g,-398,-494,862,1030,'#0000006D',17,12)
          torn(g,-430,-517,860,1023,'#FEFAE9',56,11)
          g.fillStyle=ink;g.fillRect(-373,-449,741,6);g.fillRect(-373,-434,741,2)
          type(s.heading.replaceAll('\n',''),-366,-330,95,751,ink,'left')
          g.fillRect(-370,-238,740,4)
          const rows=s.rows||[],r=rng(i+10)
          rows.forEach((q,j)=>{
            let y=-143+110*j
            const a=ease((time-.14-j*Math.min(.35,dur*.12))/.39)
            if(j===rows.length-1)torn(g,-365,y-36,Math.max(1,711*a),76,gold,41,9)
            type(String(j+1).padStart(2,'0'),-322,y,35,72,red)
            g.save();g.beginPath();g.rect(-268,y-66,659*a,137);g.clip()
            type(q,-258,y,57,646,ink,'left');g.restore()
          })
          g.fillStyle='#A9A89D'
          for(let j=0;j<6;j++)g.fillRect(-366,285+j*23,344+r()*267,9)
          torn(g,-122,-555,253,84,'#EBC080AB',63,5)
        })
        const fall=s.stamp?(hit<0?clip(-hit/.38)*240:ease(hit/.44)*75):0
        sticker(s.object,(s.rows?.length||0)>=4?846+fall*.49:754+fall*.45,((s.rows?.length||0)>=4?1196:1113)-fall*.36+bob,(s.rows?.length||0)>=4?284:432,8+sin(u*2)*5,z(.23))
        if(s.stamp)stamp(s.stamp,425,1141,475,hit)
      } else if(s.layout==='quote'){
        const flip=i%2===1
        burst(flip?718:295,987,537,accent,-7*cut,21)
        const flight=s.object==='plane' ? (ease((p-.64)/.44)*340):0
        const ring=s.object==='phone'?Math.sin(cut*28)*8*(1-ease(p*1.35)):0
        sticker(s.object,(flip?662-64*p:342+64*p)+flight,1036+bob-flight*.73,622,(flip?14:-15)+sin(u*2)*6+ring,z(.09))
        rays(flip?214:795,1018,fg,flip?191:-12,z(.39))
        badge(91,243)
        group(504+slide(0),550,-3+2*p,1,()=>{
          const h=labels.length*135+142
          torn(g,-441,-h/2+13,924,h,ink,101,15)
          torn(g,-457,-h/2,923,h,paper,76,15)
          labels.forEach((q,j)=>{
            const yy=(j-(labels.length-1)/2)*135
            if(j===labels.length-1)torn(g,-393,yy-43,Math.max(1,781*ease((time-dur*.36)/.56)),105,gold,17,5)
            type(q,0,yy,labels.length===1?138:106,854,ink)
          })
          type('“',-383,-h/2+81,147,124,red)
          type('”',383,h/2+26,158,124,red)
        })
        if(s.sub)strip(s.sub,419,777,83,603,ink,paper,4,z(.35))
      } else {
        badge(86,222)
        burst(498,1047,529,accent,12-9*cut,22)
        if(s.second)sticker(s.second,772-p*73,888+bob,377,12,z(.19))
        sticker(s.object,476+sin(u*1.5)*29,1014-bob,652,8-14*p,z(0))
        labels.forEach((q,j)=>{
          const y=423+j*178
          if(!j)type(q,507-slide(.04),y,149,882,fg)
          else strip(q,515,y,146,865,s.theme==='ink'?gold:ink,s.theme==='ink'?ink:paper,-4,z(Math.min(.65,dur*.24)))
        })
      }
    })
    if(s.source)strip(s.source,496,1343,31,850,bg===ink?paper:ink,bg===ink?ink:paper)
    if(!cover){
      caption(project.cues.find(q=>q.start<=t&&t<q.end),t)
      const part=t/project.scenes.at(-1).end
      g.fillStyle=ink;g.fillRect(85,1745,817,7)
      g.fillStyle=paper;g.fillRect(85,1745,817*part,7)
      g.fillRect(80+817*part,1734,11,30)
      if(i>0&&time<.205){
        group(0,0,-6,1,()=>{
          const shift=1700*(time+.116)/.321
          torn(g,shift-300,-140,300,2320,paper,41,48)
          torn(g,shift-300,-140,261,2320,accent,89,29)
        })
      }
      const left=s.end-t
      if(i<project.scenes.length-1&&left<.116){
        const w=1700*(.116-left)/.321+30
        group(0,0,-6,1,()=>{torn(g,w-330,-140,300,2320,paper,41,48);torn(g,w-330,-140,261,2320,palette[project.scenes[i+1].theme][2],89,29)})
      }
    }
  }
  return (t,cover=false)=>{
    const i=cover?0:Math.max(0,project.scenes.findLastIndex(s=>t>=s.start))
    g.save();g.scale(width/1080,width/1080)
    draw(project.scenes[i],i,t,cover);g.restore()
    return c
  }
}
module.exports={renderer,sprites}
