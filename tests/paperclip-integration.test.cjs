'use strict';

const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {createCanvas} = require('@napi-rs/canvas');
const {readProject} = require('../scripts/project.cjs');
const {renderer} = require('../scripts/paperclip.cjs');

const icon = '插图/标记.png';
const legacy = [
  {layout: 'cover', heading: '纸飞机的故事', object: 'plane'},
  {layout: 'hero', heading: '一张纸', object: 'folder'},
  {layout: 'duel', heading: '两种折法', object: 'plane', second: 'books', left: '起飞', right: '收藏'},
  {layout: 'quote', heading: '让它飞吧', object: 'megaphone', source: '手记'},
  {layout: 'document', heading: '起飞前', rows: ['对齐机翼', '找准方向'], stamp: '通过'},
  {layout: 'end', heading: '又一段旅程', object: 'globe'},
];

function fixture(t, orientation, scenes, alternate = false) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'paperclip-render-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  const audio = 'voice.wav', captions = 'captions.srt';
  fs.copyFileSync(path.resolve(__dirname, '../sample/sketch/voice.wav'), path.join(dir, audio));
  const file = path.join(dir, 'project.json');
  const stamp = i => '00:00:' + String(Math.floor(i * 11 / scenes.length)).padStart(2, '0') + ',000';
  fs.writeFileSync(path.join(dir, captions), scenes.map((s, i) =>
    `${i + 1}\n${stamp(i)} --> ${stamp(i + 1)}\n${s.heading}。\n`).join('\n'));
  if (scenes.some(s => s.parts)) {
    const png = createCanvas(96, 96), g = png.getContext('2d');
    g.fillStyle = alternate ? '#1343cd' : '#f000ab';
    g.fillRect(6, 6, 84, alternate ? 28 : 84);
    fs.mkdirSync(path.join(dir, '插图'));
    fs.writeFileSync(path.join(dir, icon), png.toBuffer('image/png'));
  }
  fs.writeFileSync(file, JSON.stringify({
    title: '纸飞机的故事', audio, captions, style: 'paperclip', orientation,
    scenes: scenes.map((s, i) => ({from: i + 1, to: i + 1, ...s})),
  }));
  return readProject(file);
}

// Read the content area, ignoring the outside border and the bottom subtitle strip.
function snapshot(canvas, width, height) {
  assert.deepEqual([canvas.width, canvas.height], [width, height]);
  const rgba = Buffer.from(canvas.data());
  assert.equal(rgba.length, width * height * 4);
  let dark = 255, light = 0, visible = 0;
  for (let y = Math.floor(height * .08); y < height * .8; y++) {
    for (let x = Math.floor(width * .08); x < width * .92; x++) {
      const i = (y * width + x) * 4;
      if (rgba[i + 3] < 128) continue;
      const gray = (rgba[i] + 2 * rgba[i + 1] + rgba[i + 2]) / 4;
      dark = Math.min(dark, gray);
      light = Math.max(light, gray);
      visible++;
    }
  }
  assert.ok(visible > 100 && light - dark > 35, '画面主体为空或近乎单色');
  return rgba;
}

for (const [orientation, width, height] of [['portrait', 270, 480], ['landscape', 480, 270]]) {
  test(`paperclip ${orientation} 封面与原六种构图可绘制，跨镜头回看一致`, async t => {
    const project = fixture(t, orientation, legacy);
    const paint = await renderer(project, width);
    const pixels = (time, cover = false) => snapshot(paint(time, cover), width, height);
    const cover = pixels(0, true);
    const times = project.scenes.map(s => s.start + .7 * (s.end - s.start));
    const frames = times.map(time => pixels(time));
    for (let i = 1; i < frames.length; i++) {
      assert.ok(!frames[i].equals(frames[i - 1]), legacy[i].layout + ' 未切换画面');
    }
    assert.ok(cover.equals(pixels(0, true)), '重复绘制封面不一致');
    assert.ok(frames[2].equals(pixels(times[2])), '跨镜头回看出现残留');
  });

  for (const layout of ['flow', 'breakdown']) {
    test(`paperclip ${orientation} ${layout} 实际绘制相对路径 PNG 和内置物件`, async t => {
      const parts = [{object: 'books', label: '选纸'}, {object: icon, label: '折叠'}, {object: 'plane', label: '起飞'}];
      const scenes = [{layout, heading: '折一架纸飞机', parts, camera: 'overview'}];
      async function render(alternate) {
        const project = fixture(t, orientation, scenes, alternate);
        assert.ok(path.isAbsolute(project.scenes[0].parts[1].object));
        const paint = await renderer(project, width);
        const first = snapshot(paint(8), width, height);
        paint(1);
        assert.ok(first.equals(snapshot(paint(8), width, height)), '重新绘制同一帧应保持一致');
        return first;
      }
      // Only the pixels of the supplied PNG change. An ignored asset must fail the test.
      const a = await render(false), b = await render(true);
      let changed = 0;
      for (let i = 0; i < a.length; i += 4) {
        if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 25) changed++;
      }
      assert.ok(changed > 12, '替换 PNG 后未见物件变化');
    });
  }
}
