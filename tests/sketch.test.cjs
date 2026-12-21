'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const path=require('node:path')
const {createCanvas}=require('@napi-rs/canvas')
const {readProject,sheets}=require('../scripts/project.cjs')
const {renderer}=require('../scripts/sketch.cjs')
const draw=require('../scripts/ink-objects.cjs')
const sample=path.resolve(__dirname,'../sample/sketch/project.json')
test('同一份手绘分镜生成不同画幅，画面随时间变化且可重复渲染',async()=>{
  for(const [orientation,w,h] of [['portrait',270,480],['landscape',480,270]]){
    const p=readProject(sample,{orientation})
    const frame=await renderer(p,w)
    assert.equal(frame(0,true).width,w)
    assert.equal(frame(0,true).height,h)
    for(const s of p.scenes){
      const a=s.start+(s.end-s.start)*.36,b=s.start+(s.end-s.start)*.81
      const first=Buffer.from(frame(a).data())
      const next=Buffer.from(frame(b).data())
      assert.ok(!first.equals(next))
      assert.ok(first.equals(Buffer.from(frame(a).data())))
    }
  }
})
test('纸拼贴工程可以直接切到手绘插画，文件和双栏构图都能渲染',async()=>{
  const p=readProject(path.resolve(__dirname,'../sample/project.json'),{style:'sketch'})
  const f=await renderer(p,270)
  Object.assign(p.scenes[0],{layout:'duel',left:'纸飞机',right:'一本书',tag:'从纸到书'})
  const pair=Buffer.from(f(1).data())
  Object.assign(p.scenes[0],{layout:'document',rows:['一张纸','一本书'],stamp:'落下'})
  assert.ok(!pair.equals(Buffer.from(f(1).data())))
})
test('所有内置物件都有独立的原生绘制和动态变化',()=>{
  const c=createCanvas(300,300),g=c.getContext('2d')
  function pixels(name,t) {
    g.clearRect(0,0,300,300)
    g.save();g.translate(150,150);draw(g,name,t);g.restore()
    return Buffer.from(c.data())
  }
  for(const name of Object.values(sheets).join(' ').split(' ')){
    const a=pixels(name,0)
    assert.ok(a.some(value=>value!==0),name)
    assert.ok([.27,.68,1.43,2.25].some(t=>!a.equals(pixels(name,t))),name)
  }
})
