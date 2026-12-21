'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const os=require('node:os')
const {parseSrt,readProject,auto}=require('../scripts/project.cjs')
const {renderer}=require('../scripts/art.cjs')
const mix=require('../scripts/sound.cjs')
const sample=path.resolve(__dirname,'../sample/project.json')
test('UTF-8 BOM、毫秒点号、换行与空白行',()=>{
  let sub='\ufeff1\r\n00:00:00.105 --> 00:00:01,600\r\n中\r\n文\r\n \r\n2\r\n00:00:01,600 --> 00:00:02,040\r\n稿'
  const cues=parseSrt(sub)
  assert.deepEqual(cues[0],{start:.105,end:1.6,text:'中 文'})
  assert.throws(()=>parseSrt(sub.replace('01,600 -->','01,400 -->')),/重叠/)
  assert.throws(()=>parseSrt(''),/格式/)
  assert.equal(auto(cues,'测试')[0].layout,'cover')
})
test('本地工程、分镜覆盖与路径边界',t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'timeline-'))
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}))
  const p=JSON.parse(fs.readFileSync(sample))
  for(const key of ['audio','captions'])fs.copyFileSync(path.join(path.dirname(sample),p[key]),path.join(dir,p[key]))
  const load=(changes)=>{
    const file=path.join(dir,'project.json')
    fs.writeFileSync(file,JSON.stringify({...p,...changes}))
    return readProject(file)
  }
  assert.equal(load({}).scenes.length,2)
  assert.throws(()=>load({scenes:[p.scenes[1]]}),/连续/)
  assert.throws(()=>load({scenes:[p.scenes[0]]}),/没有覆盖/)
  assert.throws(()=>load({audio:'https://example.invalid/test.wav'}),/本地/)
  assert.throws(()=>load({scenes:[{from:1,to:2,theme:'missing'}]}),/无效/)
  assert.equal(load({scenes:undefined}).scenes.at(-1).to,2)
})
test('导入示例后封面、动画与六种构图均可绘制',async()=>{
  const p=readProject(sample)
  const paint=await renderer(p,270)
  assert.equal(paint(0,true).height,480)
  const start=Buffer.from(paint(.2).data())
  assert.ok(!start.equals(Buffer.from(paint(.8).data())))
  for(const layout of ['cover','hero','quote','duel','document','end']){
    Object.assign(p.scenes[0],{layout,tag:'正文',left:'A',right:'B',rows:['规则','例外'],stamp:'通过'})
    assert.equal(paint(1.2).data().length,270*480*4)
  }
})
test('混音有界且确定，可单独关闭',()=>{
  const make=()=>new Float32Array(96000).fill(.05)
  const o={scenes:[{start:.4,stamp:'印'}],music:true,foley:true}
  const a=mix({...o,pcm:make()})
  assert.deepEqual(a,mix({...o,pcm:make()}))
  assert.ok(a.every(x=>Number.isFinite(x)&&Math.abs(x)<1))
  assert.deepEqual(make(),mix({pcm:make()}))
})
