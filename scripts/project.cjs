'use strict'
const fs = require('node:fs')
const path = require('node:path')
const sheets = {
  desk:'computer typewriter clock server chip plane lamp megaphone books',
  world:'phone camera globe microscope train rocket scales folder coins',
  rules:'lock gate key news stamp barrier safe fan cluster'
}
const objects = Object.values(sheets).join(' ').split(' ')
const layouts = ['cover','hero','duel','quote','document','end']
const dataLayouts = {chart:'chart',grid:'grid',flow:'parts',breakdown:'parts'}
const themes = ['blue','gold','cream','ink','red']
const settings = ['sky','window','book','open','plain']
const cameras = ['auto','pan','push','pull','overview']
const shortText = value => typeof value==='string' && value.trim().length>0 && !/[\r\n]/.test(value)
function time(s) {
  const [h,m,v,ms] = s.split(/[:,.]/).map(Number)
  if (m>59 || v>59) throw Error('SRT 时间越界 '+s)
  return h*3600+60*m+v+ms/1000
}
function parseSrt(src) {
  let prev=0
  return src.trim().replace(/\r/g,'').split(/\n[ \t]*\n+/).map((part,i)=>{
    const m=/^(?:\d+\n)?(\d+:\d\d:\d\d[.,]\d\d\d)\s*-->\s*(\d+:\d\d:\d\d[.,]\d\d\d)[^\n]*\n([\s\S]+)/.exec(part)
    if(!m) throw Error('SRT 第 '+(i+1)+' 条格式有误')
    if(/(?:^|\n)[ \t]*\d+:\d\d:\d\d[.,]\d\d\d\s*-->/.test(m[3]))
      throw Error('SRT 第 '+(i+1)+' 条中又有时间码，请用空行分隔字幕')
    const start=time(m[1]),end=time(m[2]),text=m[3].replace(/\n/g,' ').trim()
    if(start<prev || !(end>start) || !text) throw Error('字幕重叠、倒序或为空，第 '+(i+1)+' 条')
    prev=end
    return {start,end,text}
  })
}
function infer(t,n) {
  const map=[[/时间|秒|天|时钟/,'clock'],[/价格|成本|钱|元/,'coins'],[/芯片|显卡/,'chip'],
    [/代码|编程|电脑/,'computer'],[/研究|实验/,'microscope'],[/文件|资料/,'folder'],[/限制|禁止/,'barrier'],
    [/发布|宣布|发声/,'megaphone'],[/电话|联系/,'phone'],[/世界|全球/,'globe'],[/算法|算力/,'cluster'],
    [/视频|拍摄/,'camera'],[/纸|飞/,'plane'],[/列车|运输/,'train'],[/书|学习/,'books'],[/安全|密码/,'lock']]
  return map.find(([re])=>re.test(t))?.[1] || ['typewriter','folder','lamp','globe','clock','rocket','phone'][n%7]
}
function auto(cues,title) {
  const scenes=[]
  for(let i=0;i<cues.length;) {
    let a=i++
    while(i<cues.length && cues[i-1].end-cues[a].start<2.6 && cues[i].end-cues[a].start<=5.4) i++
    const n=scenes.length, t=cues.slice(a,i).map(c=>c.text).join('')
    scenes.push({from:a+1,to:i,layout:n===0?'cover':i===cues.length?'end':'hero',
      heading:n?cues[a].text.replace(/[，。；、：,.]+$/,''):title, object:infer(t,n),theme:themes[n%4]})
  }
  return scenes
}
function presentation({style='collage',orientation='portrait'}) {
  if(!['sketch','collage','paperclip'].includes(style)) throw Error('style 应为 sketch、paperclip 或 collage')
  if(!['landscape','portrait'].includes(orientation)) throw Error('orientation 应为 landscape 或 portrait')
  if(style==='collage' && orientation==='landscape') throw Error('横屏仅支持 sketch 和 paperclip。')
  return {style,orientation}
}
function validateScene(s,style,index,image) {
  const where='，分镜 '+index
  if(typeof s.layout==='string' && Object.hasOwn(dataLayouts,s.layout)) {
    if(style!=='paperclip') throw Error('layout '+s.layout+' 仅适用于 paperclip'+where)
    const field=dataLayouts[s.layout]
    if(s[field]==null) throw Error('layout '+s.layout+' 需要 '+field+where)
  } else if(!layouts.includes(s.layout)) throw Error('无效 layout'+where)
  if(!themes.includes(s.theme)) throw Error('无效 theme'+where)
  if(s.setting!==undefined && !settings.includes(s.setting)) throw Error('无效 setting'+where)
  if(s.ink!==undefined && (style==='collage'||!['trace','wash'].includes(s.ink)))
    throw Error('ink 仅适用于 sketch 和 paperclip，可选 trace 或 wash'+where)
  if(s.camera!==undefined && !cameras.includes(s.camera)) throw Error('无效 camera'+where)
  if(s.chart!==undefined) {
    const {labels,values,unit}=s.chart??{}
    if(!Array.isArray(labels)||labels.length<2||labels.length>5||!labels.every(shortText))
      throw Error('chart.labels 需要 2～5 个非空短标签'+where)
    if(!Array.isArray(values)||values.length!==labels.length||
       !values.every(n=>Number.isFinite(n)&&n>=0)||!values.some(n=>n>0))
      throw Error('chart.values 需要与标签一一对应的非负数，至少一个大于零'+where)
    if(unit!==undefined && !shortText(unit)) throw Error('chart.unit 应为单行短文字'+where)
  }
  if(s.grid!==undefined) {
    if(s.secondHit!==undefined && (!Number.isFinite(s.secondHit)||s.secondHit<=s.hit)) throw Error("secondHit 应晚于 hit"+where)
    const {cols,rows,factor=2}=s.grid??{}
    if(!Number.isInteger(cols)||cols<1||cols>16||!Number.isInteger(rows)||rows<1||rows>12)
      throw Error('grid 需要 1～16 列和 1～12 行，均为整数'+where)
    if(![2,3].includes(factor)) throw Error('grid.factor 应为 2 或 3'+where)
    if(cols*rows*factor**2>768) throw Error('grid 放大后不能超过 768 格'+where)
  }
  if(s.parts!==undefined) {
    if(!Array.isArray(s.parts)||s.parts.length<2||s.parts.length>4)
      throw Error('parts 需要 2～4 项'+where)
    s.parts=s.parts.map((part,i)=>{
      if(!shortText(part?.label)||!shortText(part?.object))
        throw Error('parts 第 '+(i+1)+' 项需要 object 和非空 label'+where)
      return {...part,object:image(part.object)}
    })
  }
}
function readProject(filename, overrides={}) {
  const base=path.dirname(path.resolve(filename))
  const p=JSON.parse(fs.readFileSync(filename,'utf8').replace(/^\uFEFF/,''))
  const view=presentation({style:overrides.style??p.style,orientation:overrides.orientation??p.orientation})
  const local=(name,ext)=>{
    if(typeof name!=='string'|| !ext.test(name)|| path.isAbsolute(name)||/[:\0]/.test(name)) throw Error('需要工程目录内的本地文件 '+name)
    const f=fs.realpathSync(path.resolve(base,name))
    if(path.relative(fs.realpathSync(base),f).startsWith('..') || !fs.statSync(f).isFile()) throw Error('素材必须位于工程目录内')
    return f
  }
  const image=name=>objects.includes(name)?name:local(name,/\.(png|webp|jpg|jpeg)$/i)
  const audio=local(p.audio,/\.(wav|mp3|m4a|flac|aac|ogg|opus)$/i),captions=local(p.captions,/\.srt$/i)
  const cues=parseSrt(fs.readFileSync(captions,'utf8'))
  if(typeof p.title!=='string'||!p.title.trim()) throw Error('缺少标题 title')
  const rows=p.scenes??auto(cues,p.title)
  if(!Array.isArray(rows)||!rows.length) throw Error('没有分镜')
  let next=1
  const scenes=rows.map((row,i)=>{
    if(row.from!==next||!Number.isInteger(row.to)||row.to<next||row.to>cues.length) throw Error('分镜须连续覆盖字幕，从第 '+next+' 条开始')
    next=row.to+1
    const s={theme:themes[i%4],layout:i?'hero':'cover',object:infer(cues[row.from-1].text,i),
      heading:i?cues[row.from-1].text:p.title,hit:.55,...row,
      start:i?cues[row.from-1].start:0,end:cues[row.to]?.start??cues.at(-1).end}
    validateScene(s,view.style,i+1,image)
    for(const k of ['object','second']) if(s[k]) s[k]=image(s[k])
    if(typeof s.heading!=='string'||!s.heading.trim()||!Number.isFinite(s.hit)||s.hit<0) throw Error('请核对 heading 和 hit')
    for(const k of ['tag','sub','stamp','source','left','right']) if(s[k]!=null&&typeof s[k]!=='string') throw Error(k+' 应为文字')
    for(const k of ['focus','en']) if(s[k]!==undefined && !shortText(s[k])) throw Error(k+' 应为单行短文字，分镜 '+(i+1))
    if(s.focus && !s.heading.includes(s.focus)) throw Error('focus 应为 heading 中的文字，分镜 '+(i+1))
    if(s.rows && (!Array.isArray(s.rows)||s.rows.length>4||s.rows.some(x=>typeof x!=='string'))) throw Error('rows 需要 1～4 条文字')
    return s
  })
  if(next!==cues.length+1) throw Error('分镜没有覆盖全部字幕')
  return {title:p.title,...view,audio,captions,cues,scenes}
}
module.exports={readProject,parseSrt,sheets,auto,presentation}
