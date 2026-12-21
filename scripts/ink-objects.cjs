'use strict'

// Vector miniatures. The origin is the centre of a 280 x 280 sheet.
// Wobbles in the contours are fixed, so the ink stays still between frames.
const ink='#393329', milk='#fff6df', white='#fffdf4', rust='#cb7b47'
const gold='#efbd66', teal='#49756e', blue='#324762', mist='#bfd2c5', sand='#ebd6b1'
const {sin,cos,PI}=Math
const TAU=2*PI

module.exports=function draw(g,name,t=0,decorated=true) {
  function group(x,y,angle,paint){
    g.save()
    g.translate(x,y)
    g.rotate(angle)
    paint()
    g.restore()
  }

  // A pair of numbers draws a line. An array draws a quadratic or cubic curve.
  function path(fill,points,w=4,color=ink){
    g.beginPath()
    g.moveTo(points[0],points[1])
    for(let i=2;i<points.length;i++){
      const p=points[i]
      if(typeof p==='number') g.lineTo(p,points[++i])
      else if(p.length===4) g.quadraticCurveTo(...p)
      else g.bezierCurveTo(...p)
    }
    if(fill){
      g.closePath()
      g.fillStyle=fill
      g.fill()
    }
    if(w){
      g.strokeStyle=color
      g.lineWidth=w
      g.stroke()
    }
  }
  const line=(points,w=3,color=ink)=>path(null,points,w,color)
  function oval(x,y,rx,ry,fill,w=4,color=ink){
    g.beginPath()
    g.ellipse(x,y,rx,ry,0,0,TAU)
    if(fill){
      g.fillStyle=fill
      g.fill()
    }
    if(w){
      g.lineWidth=w
      g.strokeStyle=color
      g.stroke()
    }
  }
  const circle=(x,y,r,fill,w=4,color=ink)=>oval(x,y,r,r,fill,w,color)
  function box(x,y,a,b,r,fill,w=4,color=ink){
    const u=x+a,v=y+b
    path(fill,[x+r,y,[(x+u)/2,y-1.6,u-r,y],[u,y,u,y+r],
      [u+1,(y+v)/2,u,v-r],[u,v,u-r,v],[(x+u)/2,v+1.4,x+r,v],
      [x,v,x,v-r],[x-1.1,(y+v)/2,x,y+r],[x,y,x+r,y]],w,color)
  }
  function star(x,y,r,color=rust){
    const s=r*(.84+.16*sin(4*t+x))
    path(color,[x,y-s,[x+1,y-1,x+s*.73,y],[x+1,y+1,x,y+s],
      [x-1,y+1,x-s*.73,y],[x-1,y-1,x,y-s]],0)
  }
  function foot(y,r){
    oval(2,y,r,6,'#a079482c',0)
  }
  function ray(x,y,angle,r){
    const start=5+3*sin(6*t+y)
    line([x+start*cos(angle),y+start*sin(angle),
      x+(start+r)*cos(angle),y+(start+r)*sin(angle)],3.8,rust)
  }
  function writing(x,y,w,n=3,dy=12){
    for(let i=0;i<n;i++){
      const a=i===n-1?.69:1
      line([x,y+i*dy,[x+w*a*.5,y+i*dy+sin(i+4)*2,x+w*a,y+i*dy]],2.5,'#8e8067')
    }
  }
  function slats(x,y,n){
    for(let i=0;i<n;i++)line([x+i*7,y,x+i*7-1,y+10],2)
  }
  g.save()
  g.lineCap='round'
  g.lineJoin='round'
  switch(name){
    case 'plane':{
      // The trailing loop runs off the folded wing rather than the nose.
      g.save()
      g.setLineDash([8,10])
      g.lineDashOffset=-t*33
      if(decorated)line([-132,66,[-66,134,0,111,-11,82],[-21,55,-43,112,-65,104],[-90,92,-76,73,-59,68]],2.9,rust)
      g.restore()
      group(1,-8+3*sin(2*t),-.055+.04*sin(t*2.7),()=>{
        path(mist,[-57,14,-48,66,119,-88],4)
        path(teal,[-48,66,-20,26,119,-88],3.7)
        path(white,[-120,-24,[4,-58,119,-88],-56,15],4.6)
        path(sand,[-116,-24,-59,6,102,-80,-56,11],0)
        line([-57,15,119,-88],3.6)
        path(milk,[-28,23,119,-88,[96,3,68,88]],4.6)
        path(gold,[49,69,76,-40,112,-78,65,81],0)
        path(gold,[-10,28,12,43,69,-46],0)
        line([16,43,51,67],2,'#ac6b45')
      })
      star(-77,-74,12)
      star(106,45,9,teal)
      break
    }
    case 'books':{
      foot(100,111)
      function volume(x,y,w,h,c,flip,lean){
        group(x,y,lean,()=>{
          if(flip)g.scale(-1,1)
          path(c,[w,0,4,0,[-10,1,-11,h-1,4,h],w,h,w-5,h-7,w-5,7],3.8)
          path(milk,[w-3,6,18,6,[11,h/2,18,h-6],w-3,h-6,[w-8,h/2,w-3,6]],2.4)
          line([11,1,10,h-2],1.9)
          line([26,h*.56,w-32,h*.5],1.8,'#b29b7a')
          line([w-42,11,w-9,11],1.6,'#b29b7a')
        })
      }
      volume(-101,62,203,34,teal,false,.01)
      volume(83,27,191,35,rust,true,.01)
      volume(-79,-3,183,31,blue,false,-.009)
      path(gold,[49,42,66,43,66,80,57,71,48,80],2.7)
      group(0,-10,0,()=>{
        path(teal,[-116,-22,115,-23,113,1,19,3,[4,13,-13,4],-116,2],3.8)
        for(const d of [-1,1]){
          g.save()
          g.scale(d,1)
          path(milk,[0,-53,[40,-86,107,-66],109,-5,[49,-15,0,-1]],3.5)
          line([1,-7,[32,-26,107,-14]],2,'#998567')
          path(white,[0,-53,[43,-90,105,-71],103,-21,[43,-40,0,-9]],3.5)
          for(let j=0;j<3;j++){
            const y=-52+j*11
            line([19,y,[48,y-15,84-j*7,y-10]],2.1,'#a7987f')
          }
          g.restore()
        }
        const a=PI*(1-cos(t*2.1+.26))*.5
        const dx=91*cos(a), dy=-29-38*sin(a)
        path(white,[0,-9,[dx*.6+10*sin(a),dy-20,dx,dy],
          dx+3,dy-46,[dx*.68,dy-60,1,-53]],3.2)
        line([.21*dx,-42,[.44*dx,dy-47,.79*dx,dy-39]],2,'#b29b7a')
      })
      break
    }
    case 'typewriter':{
      const k=Math.floor((t*4)%12)
      foot(106,113)
      box(-92,85,23,19,5,ink)
      box(65,85,23,19,5,ink)
      box(-91,-50,182,98,15,teal)
      group(18-k*3,0,0,()=>{
        box(-94,-58,189,29,6,blue,3.8)
        for(const d of [-1,1]){
          box(100*d-10,-55,19,21,5,gold,3)
          slats(100*d-4,-50,2)
        }
        path(white,[-64,-32,-67,-116,[1,-120,64,-116],66,-32],3.8)
        writing(-48,-98,90,3,13)
        line([-48,-59,-46+7*k,-59],2.6,rust)
        line([-80,-50,-88,-76,-106,-77],4)
        line([-107,-77,-101,-77],8)
      })
      box(-89,-39,178,38,10,mist)
      path(teal,[-85,-24,-52,-24,[-6,14,52,-24],86,-24,98,44,-98,44],4)
      oval(0,0,18,8,gold,2.7)
      box(-110,64,220,32,8,teal)
      path(mist,[-89,14,91,14,[96,16,96,23],110,73,[112,81,104,82],
        -106,81,[-113,81,-110,73],-97,23,[-95,14,-89,14]],4)
      for(let j=0;j<3;j++)for(let i=0;i<8;i++){
        const pressed=(k*7)%24===j*8+i
        const x=(i-3.5)*(21+j),y=27+17*j
        oval(x,y+2,7.3,6,ink,1.5)
        oval(x,y+(pressed?3:0),7,5.4,pressed?gold:milk,2.5)
      }
      box(-44,71,88,7,3,milk,2.2)
      break
    }
    case 'computer':{
      foot(98,100)
      box(-93,-98,185,158,15,sand)
      box(-99,-101,182,155,15,milk)
      box(-81,-84,146,101,12,blue)
      line([-67,-65,-55,-56,-67,-47],3.8,gold)
      if(sin(t*5)>-.3)line([-45,-46,-26,-46],4,milk)
      writing(-67,-25,92,2,15)
      slats(-74,29,6)
      line([8,33,50,33],4)
      circle(65,34,4,rust,2)
      path(sand,[-94,66,82,66,111,90,110,99,-113,99,-113,90],4)
      path(white,[-94,66,82,66,111,90,-113,90],3.3)
      for(let i=0;i<12;i++)line([-84+i*14,72,-85+i*14,83],2)
      line([-88,78,78,78],2)
      break
    }
    case 'clock':{
      foot(110,91)
      for(const d of [-1,1]){
        line([d*53,79,d*67,105],13)
        group(71*d,-73,d*(.63+sin(t*12)*.044),()=>{
          line([0,-34,0,34],6)
          path(gold,[-41,0,[-40,-41,40,-41,41,0]],4)
        })
      }
      line([0,-81,0,-101],5)
      box(-13,-106,26,8,3,teal,3)
      circle(0,4,93,teal)
      circle(0,4,81,white,3)
      for(let i=0;i<12;i++){
        const a=i*PI/6
        line([62*cos(a),4+62*sin(a),72*cos(a),4+72*sin(a)],i%3?2.5:5)
      }
      line([-38,-25,0,4,31,-48],6)
      group(0,4,t*TAU/60,()=>line([0,17,0,-67],3,rust))
      circle(0,4,6,gold,3)
      break
    }
    case 'server':
    case 'cluster':{
      foot(103,114)
      const n=name==='cluster'?3:1
      for(let i=0;i<n;i++){
        group((i-(n-1)/2)*84,0,0,()=>{
          const w=n===1?184:72
          const h=n===1?42:36
          const count=i===1||n===1?5:4
          for(let j=0;j<count;j++){
            const y=95-h*(j+1)
            box(-w/2,y,w,h-3,6,j%2?mist:milk,3.3)
            circle(14-w/2,y+h*.45,4.2,sin(t*3+i*8+j)>0?gold:teal,2.1)
            slats(w/2-(n===1?74:34),y+h*.45-5,n===1?9:4)
            if(n===1)line([-46,y+19,-4,y+19],3.5)
          }
        })
      }
      break
    }
    case 'chip':{
      for(let i=0;i<4;i++)group(0,0,i*PI/2,()=>{
        for(let j=-3;j<=3;j++)box(j*21-5,-108,10,26,3,gold,3)
      })
      box(-86,-85,171,172,11,teal)
      box(-64,-64,128,128,8,blue,3)
      circle(-73,-73,4,milk,1)
      for(let i=0;i<4;i++)group(0,0,i*PI/2,()=>{
        line([-45,-46,-45,-5,-30,10],2.5,mist)
        circle(-45,-46,5.6,sin(t*3+i)>0?gold:mist,0)
      })
      box(-16,-16,32,32,4,gold,3)
      break
    }
    case 'lamp':{
      foot(105,107)
      const pulse=sin(t*2)
      group(35,-32,.5+.03*pulse,()=>{
        path('#efbd6630',[-43,17,-79,101,75,102,43,17],0)
        circle(0,16,24,gold,3)
        path(teal,[-57,18,[-40,-48,-12,-51],12,-51,[43,-46,57,18]],4)
        line([15,-37,[31,-28,37,-1]],3,milk)
        box(-10,-62,21,12,4,gold,3)
      })
      line([-62,90,-93,-23,38,-96,59,-89],15)
      line([-62,90,-93,-23,38,-96,59,-89],7,mist)
      circle(-93,-23,11,gold)
      circle(-62,88,10,gold)
      path(teal,[-108,102,[-106,85,-84,85],-43,85,[-18,86,-16,102]],4)
      break
    }
    case 'megaphone':{
      group(-10,0,-.28,()=>{
        path(sand,[-66,14,-46,91,[-31,100,-18,86],-30,20],4)
        box(-104,-18,24,39,7,blue)
        box(-88,-31,68,61,12,teal)
        slats(-76,-7,4)
        path(milk,[-42,-30,[13,-33,65,-80],66,80,[14,34,-42,29]],4)
        oval(63,0,32,80,rust)
        oval(63,0,23,69,gold,2.5)
        path(sand,[41,-19,59,-10,59,10,41,22],3)
        oval(58,0,5,10,teal,2.7)
        for(let j=-1;j<2;j++)ray(102,j*27,j*.59,17)
      })
      break
    }
    case 'phone':{
      foot(88,102)
      path(teal,[-96,80,-77,-30,73,-30,96,80,[0,88,-96,80]],4)
      box(-96,70,192,21,6,teal)
      line([-88,-30,[-138,-5,-118,73,-95,75]],5)
      group(0,-54,.06*sin(t*16)*Math.max(0,sin(t*3)),()=>{
        path(blue,[-104,21,[-113,-14,-65,-29,0,-29],[61,-29,113,-13,102,21],
          65,21,[66,0,-66,0,-65,21]],4)
        for(const d of [-1,1])box(d*85-23,14,46,16,6,gold,3)
      })
      circle(0,20,41,milk)
      circle(0,20,18,rust,3)
      for(let j=0;j<10;j++)circle(29*cos(j*TAU/10),20+29*sin(j*TAU/10),5.4,sand,2.1)
      ray(-86,-85,-2.16,19)
      ray(86,-85,-1.03,19)
      break
    }
    case 'camera':{
      foot(81,93)
      box(-90,-80,31,16,5,gold)
      path(blue,[-44,-57,-30,-90,26,-90,42,-57],4)
      box(-18,-83,34,11,3,milk,2)
      box(-111,-62,224,137,15,teal)
      path(milk,[-111,-21,-111,-50,[-111,-62,-98,-62],99,-62,[113,-62,113,-50],113,-20],4)
      box(-96,-49,30,17,5,blue,3)
      circle(84,-42,6,rust,2)
      circle(0,10,57,sand)
      circle(0,10,46,ink,2)
      circle(0,10,28+5*sin(t*2.7),blue,2.2,mist)
      circle(-12,-2,9,white,0)
      circle(11,19,4,white,0)
      star(60,-87,14)
      break
    }
    case 'globe':{
      foot(113,81)
      box(-9,69,18,40,5,rust)
      path(gold,[-68,114,[-62,98,-29,98],30,98,[62,98,68,114]],4)
      group(0,-14,.4,()=>{
        line([0,-96,[136,-94,138,99,0,97]],7)
        line([0,-108,0,96],5)
        circle(0,0,86,'#c6dedb')
        for(let i=-1;i<=1;i++)oval(0,0,Math.abs(i)*48+3,84,null,1.9,'#94b6ae')
        for(let i=-1;i<=1;i++)line([-73,38*i,[1,52*i,73,38*i]],1.8,'#94b6ae')
        group(0,0,.1*sin(t*1.6),()=>{
          path(teal,[-75,-31,[-60,-64,-27,-73],[-31,-58,-17,-59],[-3,-61,-19,-41],-46,-26,-33,-9,-18,-3,
            -9,10,[-7,21,-24,36],-23,57,[-33,61,-42,33],-40,18,-51,6,[-43,-7,-59,-13]],2.7)
          path(teal,[9,-34,[32,-52,51,-54],[73,-35,77,-14],55,-14,49,12,39,3,33,12,
            23,3,[22,23,10,35],[-1,39,1,13],[-12,9,-7,-10],1,-20,17,-16],2.7)
          path(teal,[44,35,62,30,62,45,43,59,32,49],2.5)
        })
      })
      break
    }
    case 'microscope':{
      foot(103,95)
      line([-40,87,[-119,11,-52,-53,7,-46]],30)
      line([-40,87,[-119,11,-52,-53,7,-46]],22,teal)
      group(18,-43+4*sin(2.2*t),.48,()=>{
        box(-13,-69,26,34,4,sand)
        box(-18,-71,36,13,4,blue)
        box(-20,-45,40,83,6,milk)
        box(-23,19,46,17,3,rust)
        box(-11,36,22,22,2,blue)
      })
      circle(-55,-23,17,gold)
      circle(-55,-23,6,ink,0)
      box(-44,29,127,11,4,blue)
      box(-12,19,59,9,3,mist,2.5)
      group(15,62,-.3,()=>oval(0,0,24,8,mist,3))
      path(teal,[-88,100,[-83,79,-64,79],62,79,[79,78,87,100]],4)
      break
    }
    case 'train':{
      line([-125,93,123,93],4)
      for(let i=0;i<8;i++){
        const a=-125+(30*i+(t*46)%30)
        line([a,98,a+8,98],3,rust)
      }
      for(let i=0;i<3;i++){
        const u=(t*.52+i/3)%1
        g.save()
        g.globalAlpha*=1-u
        circle(48-63*u,-64-52*u,8+11*u,milk,2.7)
        g.restore()
      }
      path(rust,[-108,-50,-49,-50,-48,47,-108,47],4)
      box(-115,-61,77,13,4,blue)
      box(-95,-33,31,41,5,milk)
      path(gold,[34,-8,32,-35,23,-52,70,-52,61,-35,60,-8],4)
      box(-54,-12,143,57,14,teal)
      line([51,-9,51,43],4)
      circle(87,0,11,gold)
      path(rust,[81,40,98,39,119,76,79,76],4)
      box(-114,35,213,15,4,blue)
      for(let i=-1;i<=1;i++){
        const x=i*67-9
        circle(x,65,27,blue)
        circle(x,65,19,sand,2)
        group(x,65,t*3,()=>{
          line([-17,0,17,0],2.2)
          line([0,-17,0,17],2.2)
        })
      }
      const dx=12*cos(t*3),dy=12*sin(t*3)
      line([-76+dx,65+dy,58+dx,65+dy],8)
      line([-76+dx,65+dy,58+dx,65+dy],3,gold)
      break
    }
    case 'rocket':{
      group(0,0,.49,()=>{
        path(gold,[-22,66,[0,64,22,66],[21,96,0,122+7*sin(13*t)],[-20,98,-22,66]],3)
        path(rust,[-12,65,12,65,0,98+9*cos(10*t)],0)
        box(-29,46,58,22,3,blue)
        for(const d of [-1,1])path(teal,[d*28,0,[d*73,10,d*66,74],d*20,42],4)
        path(milk,[-32,51,[-62,-49,-10,-110,0,-117],[8,-113,61,-57,32,51]],4)
        path(rust,[-30,-73,[-15,-106,0,-117],[18,-103,30,-73],[0,-65,-30,-73]],3.5)
        circle(0,-22,23,gold)
        circle(0,-22,14,blue,2)
        circle(-5,-28,4,white,0)
        line([-33,35,33,35],3)
      })
      star(-77,-41,15,teal)
      star(76,29,12)
      break
    }
    case 'scales':{
      foot(105,98)
      box(-9,-81,18,173,6,gold)
      const tilt=.16*sin(t*2.1)
      group(0,-63,tilt,()=>line([-85,0,85,0],7))
      circle(0,-63,15,rust)
      for(const d of [-1,1]){
        const x=d*81*cos(tilt), y=-63+d*81*sin(tilt)
        group(x,y,0,()=>{
          line([-45,93,0,0,45,93],3.7)
          circle(0,0,6,gold,2.4)
          path(d<0?teal:rust,[-46,91,46,91,[34,130,-36,131,-46,91]],4)
        })
      }
      path(teal,[-67,102,[-59,81,-25,81],26,81,[60,81,68,102]],4)
      break
    }
    case 'coins':{
      foot(91,109)
      for(let i=0;i<6;i++){
        const y=69-i*18
        path(gold,[-110,y,[-99,y-21,0,y-21,9,y],9,y+10,[7,y+32,-103,y+33,-110,y+10]],3.4)
        oval(-50,y,59,12,milk,3.3)
      }
      group(44,17,.14*sin(t*2.5),()=>{
        circle(0,0,71,rust)
        circle(0,0,61,gold,3)
        path(milk,[0,-33,25,0,0,33,-25,0],3.5)
        line([-40,-31,[-26,-50,1,-51]],4,milk)
        line([34,33,[19,47,1,47]],3,rust)
      })
      star(70,-81,18)
      star(105,-53,9,teal)
      break
    }
    case 'folder':{
      foot(94,103)
      path(gold,[-107,85,-117,-81,[-117,-93,-104,-93],-33,-93,-13,-69,
        92,-69,[102,-68,102,-56],104,85],4)
      const rise=12*sin(t*2)
      group(2,-14+rise,-.09,()=>{
        box(-80,-82,159,148,5,white,3)
        writing(-58,-62,111,4,16)
      })
      path(rust,[-107,86,-91,-20,[-90,-34,-76,-34],108,-34,
        [119,-33,117,-22],102,86],4)
      box(-70,-9,82,41,4,milk,3)
      writing(-58,5,59,2,12)
      break
    }
    case 'lock':{
      foot(108,83)
      const lift=10*(1-cos(t*2.7))
      const shackle=[-55,14,-55,-41-lift,[-55,-109-lift,55,-109-lift,55,-41-lift],55,-8-lift]
      line(shackle,25)
      line(shackle,17,mist)
      box(-85,-18,170,121,15,gold)
      path(blue,[-7,41,[-33,12,30,7,8,41],15,74,-15,74],3)
      line([-69,34,-69,79,-59,87],3,milk)
      break
    }
    case 'gate':{
      foot(91,124)
      const a=-.45*(1+sin(t*1.65))
      box(-109,-9,48,91,6,teal)
      box(-123,75,79,16,5,blue)
      group(-85,29,a,()=>{
        path(milk,[0,-12,193,-12,193,12,0,12],4)
        for(let i=0;i<5;i++){
          const x=i*36+20
          path(rust,[x,-10,x+17,-10,x+5,10,x-12,10],0)
        }
      })
      circle(-85,29,15,gold)
      circle(-85,29,4,ink,0)
      break
    }
    case 'key':{
      group(0,0,-.61,()=>{
        path(gold,[-40,-14,116,-14,116,29,92,29,92,13,75,13,75,25,54,25,54,13,-40,13],4)
        circle(-65,0,53,gold)
        circle(-66,0,25,milk)
        line([-97,-19,[-93,-33,-74,-37]],4,milk)
        line([-3,-3,101,-3],3,rust)
      })
      star(56,-93,15)
      star(29,72,10,teal)
      break
    }
    case 'news':{
      foot(102,95)
      group(0,0,.03*sin(t*1.75),()=>{
        path(sand,[-107,-62,102,-62,109,91,[107,102,93,102],-81,98],4)
        path(white,[-100,-99,77,-99,86,86,[86,99,97,101],-92,98,
          [-108,95,-105,84]],4)
        line([-80,-76,53,-76],8,blue)
        line([-83,-60,57,-60],2.7)
        box(-84,-44,67,73,3,mist,2.7)
        circle(-37,-28,8,gold,2)
        path(teal,[-82,18,-65,-15,-51,7,-38,-2,-18,23,-18,28,-82,28],2)
        writing(-4,-40,62,6,12)
        writing(-83,46,141,4,12)
      })
      break
    }
    case 'stamp':{
      const dy=-20*(1+cos(4*t))
      foot(103,109)
      group(0,dy,0,()=>{
        path(rust,[-38,49,[-13,26,-32,7,-40,-7],[-87,-108,84,-117,44,-7],
          [35,8,13,27,39,49]],4)
        line([-31,-39,[-26,-59,-6,-64]],4,milk)
        box(-68,40,136,18,6,gold)
        box(-98,56,196,33,8,teal)
        box(-91,88,182,10,4,blue)
      })
      if(dy>-10){
        ray(105,79,-.56,17)
        ray(-105,79,-2.58,17)
      }
      break
    }
    case 'barrier':{
      foot(91,111)
      for(const x of [-84,84]){
        line([x,-55,x,82],15)
        line([x,-55,x,82],8,sand)
        box(x-24,72,48,16,4,teal)
        circle(x,-70,15,sin(6*t)>.2?gold:rust)
      }
      for(const y of [-49,10]){
        box(-117,y,234,43,5,milk)
        for(let i=0;i<5;i++){
          const x=-111+i*45
          path(rust,[x,y+41,x+19,y+2,x+41,y+2,x+22,y+41],0)
        }
      }
      break
    }
    case 'safe':{
      foot(110,104)
      for(const x of [-85,62])box(x,78,24,28,5,blue)
      box(-109,-99,218,191,13,teal)
      box(-93,-83,186,159,9,mist)
      for(const y of [-54,23])box(-100,y,19,29,3,milk)
      circle(-12,-6,50,milk)
      for(let j=0;j<12;j++)group(-12,-6,j*PI/6,()=>line([0,-35,0,-43],2.7))
      circle(-12,-6,28,blue)
      group(-12,-6,t*.88,()=>line([0,-19,0,-8],5,gold))
      box(58,-41,12,70,6,rust)
      break
    }
    case 'fan':{
      foot(115,89)
      box(-12,33,24,72,6,gold)
      path(teal,[-68,111,[-61,92,-34,92],33,92,[64,92,68,111]],4)
      circle(0,-26,95,milk)
      for(let j=0;j<3;j++)group(0,-26,j*TAU/3+t*2.9,()=>{
        path(teal,[0,0,[-38,-74,26,-105,51,-58],[71,-26,45,-39,0,0]],3.5)
      })
      circle(0,-26,80,null,2.5)
      circle(0,-26,17,gold)
      break
    }
  }
  g.restore()
}
