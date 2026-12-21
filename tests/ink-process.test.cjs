'use strict'
const {test} = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const {createCanvas} = require('@napi-rs/canvas')
const original = require('../scripts/ink-objects.cjs')
const drawInk = require('../scripts/ink-process.cjs')
const {renderer} = require('../scripts/sketch.cjs')
const {readProject, sheets} = require('../scripts/project.cjs')
const sample = name => readProject(path.resolve(__dirname, '../sample/sketch', name + '.json'))

// Freeze the pose so changing geometry alone cannot satisfy the ink tests.
function brush() {
  const c = createCanvas(140, 140), g = c.getContext('2d')
  g.translate(70, 70)
  g.scale(.5, .5)
  return (name, mode, progress, decorated = true) => {
    g.clearRect(-140, -140, 280, 280)
    if (mode === 'base') original(g, name, .57, decorated)
    else drawInk(g, name, .57, mode, progress, decorated)
    return Buffer.from(c.data())
  }
}

test('所有物件在未启用时维持原画，两种绘制过程起点为空、终点逐像素一致', () => {
  const frame = brush()
  const blank = Buffer.alloc(140 * 140 * 4)
  for (const name of Object.values(sheets).join(' ').split(' ')) {
    const base = frame(name, 'base')
    assert.ok(base.equals(frame(name, undefined, .38)), name)
    for (const mode of ['trace', 'wash']) {
      assert.ok(blank.equals(frame(name, mode, 0)), name)
      assert.ok(base.equals(frame(name, mode, 1)), name)
    }
  }
})

test('勾线与晕染分区推进，中间帧可跨时间回看，保留未着色区域', () => {
  const frame = brush()
  function coverage(pixels) {
    let n=0
    for (let k=3; k<pixels.length; k+=4) if (pixels[k] > 170) n++
    return n
  }
  for (const name of ['plane', 'clock', 'books', 'typewriter']) {
    const full = frame(name, 'base', 1, false)
    const trace = frame(name, 'trace', .5, false)
    assert.ok(!trace.equals(frame(name, 'wash', .5, false)), name)
    for (const mode of ['trace', 'wash']) {
      const first = frame(name, mode, .14, false)
      const half = frame(name, mode, .5, false)
      const wet = frame(name, mode, mode === 'wash' ? .61 : .79, false)
      assert.ok(coverage(first) > 0 && coverage(first) < coverage(half), name)
      assert.ok(coverage(half) < coverage(wet) && coverage(wet) < coverage(full), name)
      assert.ok(full.equals(frame(name, mode, 1, false)), name)
      assert.ok(half.equals(frame(name, mode, .5, false)), name)
    }
  }
})

test('逐笔示例只改变指定入场，封面、原声、原字幕与未指定镜头保持一致', async () => {
  const base = sample('project'), ink = sample('ink')
  assert.equal(ink.audio, base.audio)
  assert.equal(ink.captions, base.captions)
  const a = await renderer(base, 180), b = await renderer(ink, 180)
  const same = (time, cover = false) => a(time, cover).data().equals(b(time, cover).data())
  assert.ok(same(0, true))
  for (const scene of ink.scenes) {
    assert.equal(same(scene.start + .45), !scene.ink)
    assert.ok(same(scene.start + 1.25))
  }
  // With only half a second on screen the drawing must finish before the cut.
  for (const p of [base, ink]) p.scenes[0].end = .5
  assert.ok(!same(.16))
  assert.ok(same(.41))
})
