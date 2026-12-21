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
const themes = ['blue','gold','cream','ink','red']
const settings = ['sky','window','book','open','plain']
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
  if(!['sketch','collage'].includes(style)) throw Error('style 应为 sketch 或 collage')
  if(!['landscape','portrait'].includes(orientation)) throw Error('orientation 应为 landscape 或 portrait')
  if(style!=='sketch' && orientation==='landscape') throw Error('横屏仅支持 sketch，请使用 --style sketch 或选择竖屏。')
  return {style,orientation}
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
    if(!themes.includes(s.theme)||!layouts.includes(s.layout)) throw Error('无效 theme 或 layout，分镜 '+(i+1))
    if(s.setting!==undefined&&!settings.includes(s.setting)) throw Error('无效 setting，分镜 '+(i+1))
    for(const k of ['object','second']) if(s[k]&&!objects.includes(s[k])) s[k]=local(s[k],/\.(png|webp|jpg|jpeg)$/i)
    if(typeof s.heading!=='string'||!s.heading.trim()||!Number.isFinite(s.hit)||s.hit<0) throw Error('请核对 heading 和 hit')
    for(const k of ['tag','sub','stamp','source','left','right']) if(s[k]!=null&&typeof s[k]!=='string') throw Error(k+' 应为文字')
    for(const k of ['focus','en']) if(s[k]!==undefined &&
      (typeof s[k]!=='string'||!s[k].trim()||/[\r\n]/.test(s[k]))) throw Error(k+' 应为单行短文字，分镜 '+(i+1))
    if(s.focus && !s.heading.includes(s.focus)) throw Error('focus 应为 heading 中的文字，分镜 '+(i+1))
    if(s.rows && (!Array.isArray(s.rows)||s.rows.length>4||s.rows.some(x=>typeof x!=='string'))) throw Error('rows 需要 1～4 条文字')
    return s
  })
  if(next!==cues.length+1) throw Error('分镜没有覆盖全部字幕')
  return {title:p.title,...view,audio,captions,cues,scenes}
}
module.exports={readProject,parseSrt,sheets,auto,presentation}
