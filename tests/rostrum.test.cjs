'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const path=require('node:path')
const {plan,gridState,bars}=require('../scripts/rostrum.cjs')
const {readProject,parseSrt}=require('../scripts/project.cjs')
const sample=readProject(path.resolve(__dirname,'../sample/paperclip/project.json'))
const {scenes}=sample

test('画格只在对应切线完成后更新，首尾和每一轴的整数都正确',()=>{
  const s=scenes[1]
  assert.deepEqual([.2,6.65,7.9,8.52,10,12.6].map(t=>gridState(s,t).total), [12,12,24,24,48,48])
  const factor3={...s,grid:{cols:3,rows:2,factor:3}}
  assert.deepEqual(gridState(factor3,11),{h:1,v:1,x:9,y:6,total:54})
  assert.equal(gridState(scenes[4],4).total,4)
})

test('从零作图，柱高与数据比例一致，读数停稳',()=>{
  const s=scenes[2], heights=(t,spec=s)=>bars(spec,t).map(b=>b.height)
  assert.deepEqual(heights(0),[0,0])
  assert.deepEqual(heights(2),[.25,0])
  assert.deepEqual(heights(5),[.25,1])
  assert.deepEqual(heights(5,{...s,chart:{values:[0,.9,.3,.2,1.8]}}).slice(0,2),[0,.5])
})

for(const wide of [false,true])test('横移、推进、拉出与全景的连续性，横屏 = '+wide,()=>{
  const {moves,at,stations}=plan(scenes,wide)
  for(const [i,m] of moves.entries()){
    const last=at(m.start), first=at(m.end)
    assert.equal(last.index,i);assert.equal(first.index,i+1)
    for(const axis of ['x','y','z']){
      assert.ok(Math.abs(last[axis]-at(m.start+.0001)[axis])<.001)
      assert.ok(Math.abs(first[axis]-at(m.end-.0001)[axis])<.001)
    }
    if(m.mode==='pan')assert.equal(at((m.start+m.end)/2).z,last.z)
    if(m.mode==='push')assert.ok(first.z>last.z)
    if(m.mode==='pull'||m.mode==='overview')assert.ok(first.z<last.z)
    if(i>0)assert.deepEqual(last,at(moves[i-1].end))
  }
  assert.equal(stations.at(-1).overview,true)
  const data=plan([scenes[0],{...scenes[1],camera:'overview'}],wide)
  assert.equal(data.stations.at(-1).overview,false)
})

test('毫秒切点在 30 fps 的边界上也不会访问不存在的分镜',()=>{
  for (const cut of [2.16,2.18,2.28,2.48,2.78,2.980001]){
    const {at}=plan([{start:0,end:cut},{start:cut,end:cut+3}],false)
    for(let i=0;i<180;i++){
      const {x,y,z,index}=at(i/30)
      assert.ok(index>=0&&index<=1&&z>0&&[x,y,z].every(Number.isFinite))
    }
  }
})

test('缺少分隔空行的 SRT 不会把时间码烙进视频',()=>{
  assert.throws(()=>parseSrt('1\n00:00:00,000 --> 00:00:01,000\n开场\n2\n00:00:01,000 --> 00:00:02,000\n结尾'),/空行/)
})
