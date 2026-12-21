'use strict'
const {createCanvas,GlobalFonts}=require('@napi-rs/canvas')
const path=require('node:path')
const {sprites}=require('./art.cjs')
const drawInk=require('./ink-process.cjs')
const {plan,gridState,bars,clamp,smooth,mix}=require('./rostrum.cjs')
const navy='#12283b', orange='#ed5129', muted='#465f6d', white='#ffffff', faint='#b8cbd2', teal='#007b82'
const tau=2*Math.PI
const ease=x=>1-(1-clamp(x))**3
const no=x=>String(x).padStart(2,'0')
const shade=(x,y,n,m)=>{
  if(n*m===1)return orange
  const i=Math.floor(4*x/n),j=Math.floor(3*y/m)
  return [['#80c6d9','#a8deeb',orange,'#8dcad8'],['#226675','#428995','#faab57','#256574'],
          ['#112e40','#174753','#225767','#122b3b']][j][i]
}

// Bake each cutout once. Arbitrary image aspect ratios are preserved.
function sticker(image) {
  const size=576,c=createCanvas(size,size),g=c.getContext('2d')
  const k=510/Math.max(image.width,image.height),w=image.width*k,h=image.height*k
  g.translate(288,283)
  for(let i=0;i<24;i++)g.drawImage(image,12*Math.cos(i*tau/24)-w/2,12*Math.sin(i*tau/24)-h/2,w,h)
  g.globalCompositeOperation='source-in';g.fillStyle=white;g.fillRect(-288,-283,576,576)
  g.globalCompositeOperation='source-over';g.drawImage(image,-w/2,-h/2,w,h)
  const cut=createCanvas(size,size),q=cut.getContext('2d')
  q.shadowBlur=15;q.shadowColor='#14283850';q.shadowOffsetY=10;q.shadowOffsetX=4
  q.drawImage(c,0,0)
  return cut
}

async function renderer(project,width=1080) {
  const wide=project.orientation==='landscape'
  const {scenes,cues}=project
  const {W,H,stations,at}=plan(scenes,wide)
  const frame=createCanvas(width,Math.round(width*H/W)),g=frame.getContext('2d')
  GlobalFonts.registerFromPath(path.resolve(__dirname,'../assets/Black.otf'),'PCB')
  GlobalFonts.registerFromPath(path.resolve(__dirname,'../assets/Sans.otf'),'PCR')
  const images=await sprites(project),cache=new Map()
  const originX=wide?960:518, originY=wide?497:808
  function group(x,y,scale,angle,fn,alpha=1) {
    if(scale<=.0001||alpha<=0)return
    g.save();g.translate(x,y);g.scale(scale,scale);g.rotate(angle);g.globalAlpha*=alpha
    fn();g.restore()
  }
  function rect(x,y,w,h,color,r=0) {
    g.fillStyle=color
    if(!r)g.fillRect(x,y,w,h)
    else {g.beginPath();g.roundRect(x,y,w,h,r);g.fill()}
  }
  function dot(x,y,r,color) {
    g.fillStyle=color;g.beginPath();g.arc(x,y,r,0,tau);g.fill()
  }
  function line(x,y,x2,y2,c=navy,w=3) {
    g.beginPath();g.strokeStyle=c;g.lineWidth=w;g.moveTo(x,y);g.lineTo(x2,y2);g.stroke()
  }
  function text(str,x,y,size,color=navy,max=860,align='center',family='PCB',focus) {
    if(!str)return
    str=String(str)
    g.font=size+'px '+family
    const px=Math.min(size,size*max/Math.max(g.measureText(str).width,1))
    g.font=px+'px '+family;g.textAlign=align;g.textBaseline='middle'
    const w=g.measureText(str).width
    g.fillStyle=color;g.fillText(str,x,y)
    if(focus && str.includes(focus)) {
      const prefix=str.slice(0,str.indexOf(focus))
      const left=x-(align==='center'?w/2:align==='right'?w:0)+g.measureText(prefix).width
      g.fillStyle=orange;g.textAlign='left';g.fillText(focus,left,y)
    }
    return w
  }
  function object(name,x,y,width,t,p=1,angle=0,ink) {
    if(!images.has(name) || p<=0)return
    const native=ink && !path.isAbsolute(name)
    group(x,y,width/(native?280:576)*(native?1:.75+.25*ease(p)),angle,()=>{
      if(native)drawInk(g,name,t,ink,p)
      else {
        if(!cache.has(name))cache.set(name,sticker(images.get(name)))
        g.drawImage(cache.get(name),-288,-288)
      }
    },native?1:ease(p))
  }
  function title(s,x,y,size,max,align='center',color=navy) {
    const lines=s.heading.split('\n').filter(Boolean)
    const em=Math.min(size,size*2.35/lines.length)
    for(const [j,l] of lines.entries())text(l,x,y+(j-(lines.length-1)/2)*em*1.22,em,color,max,align,'PCB',s.focus)
  }
  function kicker(s,i,x,y) {
    rect(x,y-23,75,46,navy,3);text(no(i+1),x+37,y-1,31,white,64)
    text(s.tag||s.en||project.title,x+96,y-1,34,muted,wide?605:700,'left')
  }
  function hero(s,t,i) {
    const x=wide?-789:-409, y=wide?-252:-514
    kicker(s,i,x,y)
    const quote=s.layout==='quote'
    title(s,x,wide?-20:-281,wide?114:130,wide?830:851,'left')
    const cap=s.source||s.sub||s.stamp
    if(cap)text(cap,x,wide?202:-65,39,muted,800,'left','PCR')
    const cx=wide?467:0,cy=wide?6:255
    group(cx,cy,1,0,()=>{
      const p=clamp((t-.05)/Math.min(s.ink?1.54:.9,(s.end-s.start)*.62))
      const k=ease(t/1.53)
      // A printed enlargement behind the cutout carries the same pixel colours into the grid.
      const photo=s.grid
      if(photo) {
        group(99,16-54*k,.91+.09*k,.105*k,()=>{
          rect(-282,-208,584,451,'#20324618')
          rect(-292,-224,584,448,white)
          const {cols,rows}=photo
          for(let j=0;j<rows;j++)for(let a=0;a<cols;a++)
            rect(-271+a*542/cols,-203+j*406/rows,542/cols+.2,406/rows+.2,shade(a,j,cols,rows))
        })
      } else {
        g.save();g.setLineDash([6,14]);g.strokeStyle='#789aa4';g.lineWidth=3
        g.beginPath();g.arc(0,0,wide?280:272,-.85,tau*k-.85);g.stroke();g.restore()
        for(let j=0;j<4;j++) {
          const a=j*tau/4+.48,r=wide?280:272
          dot(Math.cos(a)*r,Math.sin(a)*r,j?6:13,j?muted:orange)
        }
      }
      const art=photo?490:quote?465:wide?634:627
      object(s.object,photo?-173:0,photo?110:0,art,t,s.ink?p:.8+.2*p,photo?-.19+.12*k:-.06+.06*k,s.ink)
      if(s.second)object(s.second,183,120,326,t,ease((t-s.hit)/.53),.08,s.ink)
    })
  }
  function introduction(s,i) {
    kicker(s,i,wide?-802:-407,wide?-293:-516)
    title(s,wide?-802:-407,wide?-107:-359,wide?90:96,wide?638:835,'left')
    if(s.source||s.sub)text(s.source||s.sub,wide?-800:-410,wide?189:536,32,muted,wide?630:810,'left','PCR')
  }
  function grid(s,t,i) {
    introduction(s,i)
    const {cols,rows,factor=2}=s.grid,{x,y,total,h,v}=gridState(s,t)
    const cell=Math.min((wide?753:700)/cols,(wide?504:509)/rows)
    const w=cols*cell,r=rows*cell
    const first=Math.min(s.hit, (s.end-s.start)*.56)
    const count=cols*rows
    const grow=smooth(t/Math.min(1.7,first*.79||.5))
    const z=1.04-.04*grow
    group(wide?399:0,wide?-6:64,z,0,()=>{
      rect(-w/2-13,-r/2-9,w+32,r+33,'#15324816')
      rect(-w/2-16,-r/2-16,w+32,r+32,white)
      for(let a=0;a<cols;a++)for(let b=0;b<rows;b++) {
        const col=shade(a,b,cols,rows)
        rect(-w/2+a*cell,-r/2+b*cell,cell+.4,cell+.4,col)
      }
      for(let a=1;a<cols;a++)line(-w/2+a*cell,-r/2,-w/2+a*cell,r*(grow-.5),white,5)
      for(let b=1;b<rows;b++)line(-w/2,-r/2+b*cell,w*(grow-.5),-r/2+b*cell,white,5)
      function cuts(progress,horizontal) {
        if(!progress)return
        const n=horizontal?rows:cols
        for(let j=1;j<n*factor;j++)if(j%factor) {
          const d=(j/factor-n/2)*cell,ex=w*(progress-.5),ey=r*(progress-.5)
          if(horizontal)line(-w/2,d,ex,d,white,4)
          else line(d,-r/2,d,ey,white,4)
          if(progress<1){
            const x1=horizontal?ex:d,y1=horizontal?d:ey
            dot(x1,y1,10,white);dot(x1,y1,7,orange)
            line(horizontal?Math.max(-w/2,ex-60):d,horizontal?d:Math.max(-r/2,ey-60),x1,y1,orange,5)
          }
        }
      }
      cuts(h,true);cuts(v,false)
      // Recount the input groups along the narrator's final beat.
      const hold=s.end-s.start-(s.secondHit??first+1.35)-1.12
      if(v===1&&hold>1.92&&count<=24&&count>1){
        const beat=clamp(1-(s.end-s.start-t-.62)/(hold-.62))
        for(let j=0;j<count;j++){
          const a=j%cols,b=Math.floor(j/cols)
          const strength=Math.sin(Math.PI*clamp((beat*(count+3)-j)/4))
          if(strength<.001)continue
          group((a+.5)*cell-w/2,(b+.5)*cell-r/2,1,0,()=>{
            g.lineWidth=7;g.strokeStyle=orange;g.strokeRect(-cell/2+4,-cell/2+4,cell-8,cell-8)
            const radius=Math.min(39,cell*.3)
            dot(0,0,radius,navy)
            text((j+1)*factor**2,0,0,radius*1.05,white,radius*1.79)
          },strength)
        }
      }
      // Dimension lines change only when every subdivision on an axis is complete.
      const tickX=Math.min(3.57,first*.54),tickY=Math.min(4.62,first*.74)
      for(const horizontal of [true,false]){
        const u=ease((t-(horizontal?tickX:tickY))/.43)
        group(0,0,1,0,()=>{
          const label=horizontal?x:y
          const color=(horizontal?v:h)>=1?orange:navy
          const limit=horizontal?w:r
          const d=-(horizontal?r:w)/2-41
          for(let j=0;j<=label;j++) {
            const pos=limit*(j/label-.5),h=j===0||j===label?10:4
            if(horizontal)line(pos,d-h,pos,d+h,color,3)
            else line(d-h,pos,d+h,pos,color,3)
          }
          if(horizontal) {
            line(-w/2,d,w/2,d,color);text(label,0,d-35,46,color)
          } else {
            line(d,-r/2,d,r/2,color);text(label,d-34,0,45,color,56)
          }
        },u)
      }
    })
    const changed=total!==count
    text(x+' × '+y+' = '+total,wide?-802:0,wide?73:431,wide?89:103,navy,wide?603:810,wide?'left':'center','PCB',changed?String(total):'')
  }
  function chart(s,t,i) {
    introduction(s,i)
    const {labels,unit}=s.chart,items=bars(s,t),span=wide?890:808,dh=wide?480:485
    group(wide?366:0,wide?224:360,1,0,()=>{
      const slot=span/items.length, bw=Math.min(211,slot*.63)
      for(let j=1;j<=4;j++) {
        g.save();g.setLineDash([6,10]);line(-span/2,-dh*j/4,span/2,-dh*j/4,faint,2);g.restore()
      }
      if(unit)text('单位  /  '+unit,-span/2,-dh-117,32,muted,span,'left','PCR')
      for(const [j,{height,value,progress}] of items.entries()) {
        const x=slot*(.5+j)-span/2, y=-height*dh,accent=j===items.length-1?orange:teal
        rect(x-bw/2,y,bw,-y,accent)
        if(progress>0){
          const digits=(value.toString().split('.')[1]||'').length
          const v=progress>=1?value:Number((progress*value).toFixed(Math.min(digits,5)))
          text(String(v),x,y-49,70,accent,slot-18)
        }
        text(labels[j],x,54,46,navy,slot-16)
      }
      line(-span/2,0,span/2,0,navy,4)
    })
  }
function diagram(s,t,i) {
    introduction(s,i)
    const duo=s.layout==='duel', explode=s.layout==='breakdown'
    const parts=duo?[{object:s.object,label:s.left},{object:s.second||s.object,label:s.right}]:s.parts
    const n=parts.length,w=wide?920:830,d=s.end-s.start
    group(wide?359:0,wide?0:115,1,0,()=>{
      if(explode) {
        const half=Math.ceil(n/2)
        const points=parts.map((part,j)=>{
          const left=j<half, side=left?-1:1, k=left?j:j-half,m=left?half:n-half
          const p=ease((t-Math.min(s.hit,.22*d)-j*.1*d)/Math.min(.83,d*.32))
          const x=side*w*.374,y=(k-(m-1)*.5)*375
          return {part,x,y,p}
        })
        for(const {x,y,p} of points) {
          line(0,0,x*p,y*p,muted,3)
          dot(x*p,y*p,7,orange)
        }
        object(s.object,0,0,313,t,ease(t/(d*.26)),0,s.ink)
        for(const {part,x,y,p} of points) {
          object(part.object,x*p,y*p-28,207,t,p,0,s.ink)
          group(x,y+101,1,0,()=>text(part.label,0,0,37,navy,w*.26),p)
        }
      } else {
        const stacked=!wide&&n>2
        const slot=(stacked?760:w)/n,step=Math.min(.99,d*.68/n)
        parts.forEach(({object:name,label},j)=>{
          const a=(j-(n-1)*.5)*slot,x=stacked?-182:a,y=stacked?a:0
          const p=ease((t-.05-j*step)/Math.min(.67,step))
          if(j&&!duo) {
            const h=stacked?x:x-slot/2,k=stacked?y-slot/2:y
            group(h,k,p,stacked?Math.PI/2:0,()=>{
              line(-19,0,19,0,orange,6);line(7,-12,19,0,orange,6);line(7,12,19,0,orange,6)
            })
          }
          object(name,x,y,slot*.85,t,p,0,s.ink)
          group(stacked?115:x,stacked?y:slot*.51,1,0,()=>text(label,0,0,46,navy,stacked?444:slot-15),p)
        })
        if(duo)line(0,-201,0,260,faint,4)
      }
    })
  }
  function document(s,t,i) {
    introduction(s,i)
    const rows=s.rows?.length?s.rows:[s.heading],d=s.end-s.start
    group(wide?370:0,wide?-4:106,1,-.027,()=>{
      rect(-382,-294,792,622,'#15324816')
      rect(-396,-309,792,622,white)
      rect(-396,-309,792,12,teal)
      rows.forEach((row,j)=>{
        const u=ease((t-j*.14*d)/Math.min(.82,d*.22))
        group(-334,-201+j*118+27*(1-u),1,0,()=>{
          text(no(j+1),0,0,36,orange,63,'left')
          text(row,78,0,44,navy,602,'left','PCR')
          line(0,59,667,59,faint,2)
        },u)
      })
      if(s.stamp)group(211,232,ease((t-.67*d)/.33),-.12,()=>{
        rect(-130,-45,260,90,orange);text(s.stamp,0,0,45,white,230)
      })
    })
  }
  function background(cam) {
    rect(0,0,W,H,'#edf3f5')
    // Reduce grid density on pullback. Registration marks do not drift on a pan.
    const spacing=50*cam.z
    if(spacing<9)return
    const x0=originX-cam.x*cam.z,y0=originY-cam.y*cam.z
    g.fillStyle='#7794a2';g.globalAlpha=.35*clamp((spacing-9)/22)
    const q=Math.min(3,spacing*.07)
    for(let i=Math.ceil(-x0/spacing);x0+i*spacing<W;i++)
      for(let j=Math.ceil(-y0/spacing);y0+j*spacing<H;j++){
        const a=x0+i*spacing,b=y0+j*spacing
        if(!(i%5||j%5)){g.fillRect(a-7,b-1,14,2);g.fillRect(a-1,b-7,2,14)}
        else g.fillRect(a-q/2,b-q/2,q,q)
      }
    g.globalAlpha=1
  }
  function connector(a,b,u,i) {
    const vertical=a.x===b.x,sign=Math.sign(vertical?b.y-a.y:b.x-a.x)
    const pad=sign*(vertical?(wide?415:624):(wide?882:485))
    const x0=a.x+(vertical?0:pad*a.size), y0=a.y+(vertical?pad*a.size:0)
    const x1=b.x-(vertical?0:pad*b.size), y1=b.y-(vertical?pad*b.size:0)
    const px=mix(x0,x1,u),py=mix(y0,y1,u)
    g.save();g.setLineDash([6,14]);line(x0,y0,x1,y1,'#789ba9',4);g.restore()
    if(u>0)line(x0,y0,px,py,orange,6)
    if(u>0&&u<1) {
      const prev=scenes[i-1],next=scenes[i],grid=next.grid||prev.grid
      const scale=mix(a.size,b.size,u)*Math.sin(Math.PI*u)**.65
      group(px,py,scale,.17*(.5-u),()=>{
        if(grid){
          const {cols,rows,factor=2}=grid
          const count=prev.layout==='grid'?factor:1
          const k=Math.min(244/cols,192/rows), w=k*cols,h=k*rows
          rect(-w/2-9,-h/2-9,w+18,h+18,white)
          for(let x=0;x<cols;x++)for(let y=0;y<rows;y++)
            rect(-w/2+x*k,-h/2+y*k,k+.2,k+.2,shade(x,y,cols,rows))
          for(let j=1;j<cols*count;j++)line(-w/2+j*k/count,-h/2,-w/2+j*k/count,h/2,white,2)
          for(let j=1;j<rows*count;j++)line(-w/2,-h/2+j*k/count,w/2,-h/2+j*k/count,white,2)
        } else {
          dot(0,0,124,white);dot(0,0,111,'#d7e7ec')
          object(next.object,0,0,211,0,1,0,next.ink)
        }
      })
    }
  }
  function conclusion(s,u) {
    const p=ease((u-.47)/.53)
    group(originX,H*(wide?.678:.618)+41*(1-p),1,0,()=>{
      const w=wide?1328:882,h=wide?201:331
      rect(-w/2,-h/2,w,h,navy,12)
      rect(-w/2,-h/2,11,h,orange)
      if(wide){
        text(s.tag||s.sub,-611,0,47,'#bbd7da',339,'left')
        title({...s,heading:s.heading.replace(/\n/g,'   ')},s.tag||s.sub?155:0,0,78,s.tag||s.sub?887:1220,'center',white)
      } else {
        text(s.tag||s.sub,0,-112,41,'#bbd7da',790)
        title(s,0,36,84,790,'center',white)
      }
    },p)
  }
  function subtitle(cue) {
    if(!cue)return
    const str=cue.text.replace(/[，。、,！!；;]$/,'')
    const y=wide?947:1482,max=wide?1660:858,size=wide?47:53
    const rows=[]
    for(let j=0;j<str.length;) {
      const n=wide?34:16
      let k=j+n
      if(k<str.length){
        const part=str.slice(j,k)
        const at=Math.max(part.lastIndexOf('，'),part.lastIndexOf('。'),part.lastIndexOf('、'))
        if(at>=n*.45)k=j+at+1
        if(/[？?，。！!]/.test(str[k]))k++
      }
      rows.push(str.slice(j,k)); j=k
    }
    const step=Math.min(size*1.35,(wide?177:298)/Math.max(1,rows.length))
    const h=step*rows.length+24
    g.font=size+'px PCR'
    const box=Math.min(max,Math.max(...rows.map(s=>g.measureText(s).width)))+64
    rect(originX-box/2,y-h/2,box,h,'#112439f5',10)
    rows.forEach((row,i)=>text(row,originX,y+(i-(rows.length-1)/2)*step,Math.min(size,step*.82),white,max,'center','PCR'))
  }
  return function paint(time,cover=false) {
    const cam=at(cover?0:time)
    g.save();g.scale(width/W,width/W);g.lineCap='round'
    background(cam)
    group(originX,originY,cam.z,0,()=>{
      g.translate(-cam.x,-cam.y)
      for(let i=1;i<stations.length;i++) {
        const a=stations[i-1],b=stations[i]
        const overview=stations.at(-1).overview?clamp(cam.index-stations.length+2):0
        const local=clamp(cam.index-i+1)
        const alpha=Math.max(overview, Math.sin(Math.PI*local)**.6)
        if(!a.overview&&!b.overview && i>=cam.index-6 && alpha>.005)
          group(0,0,1,0,()=>connector(a,b,local,i),alpha)
      }
      for(const [i,n] of stations.entries()) {
        const s=scenes[i], d=s.end-s.start
        if(n.overview||Math.abs(i-cam.index)>7)continue
        const dx=originX+(n.x-cam.x)*cam.z,dy=originY+(n.y-cam.y)*cam.z
        const bx=.51*W*n.size*cam.z,by=.47*H*n.size*cam.z
        if(dx+bx<0||dy+by<0||dx-bx>W||dy-by>H)continue
        const t=cover?d:Math.max(0,Math.min(d,time-s.start))
        // Exclude the following row while turning a corner, then recover the
        // earlier stations during the closing overview.
        const reveal=stations.at(-1).overview ? clamp(cam.index-stations.length+2):0
        const opacity=Math.max(i>=stations.length-7?reveal:0,1-smooth((Math.abs(i-cam.index)-.65)/.35))
        group(n.x,n.y,n.size,0,()=>{
          switch(s.layout) {
            case 'grid': grid(s,t,i);break
            case 'chart': chart(s,t,i);break
            case 'document':document(s,t,i);break
            case 'flow':case 'breakdown':case 'duel':diagram(s,t,i);break
            default:hero(s,t,i)
          }
        },opacity)
      }
    })
    const station=Math.min(stations.length-1,Math.ceil(cam.index))
    if(stations[station].overview)conclusion(scenes[station],1+cam.index-station)
    if(!cover){
      subtitle(cues.find(c=>time>=c.start&&time<c.end))
      const x=wide?144:99, span=wide?1632:831,y=wide?61:136
      line(x,y,x+span,y,faint,4)
      const at=x+span*clamp(time/scenes.at(-1).end)
      line(x,y,at,y,orange,5);dot(at,y,7,orange)
    }
    g.restore()
    return frame
  }
}
module.exports={renderer}
