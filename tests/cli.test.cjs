'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {parse, main, openProject, renderOptions, soundtrack, syncDuration, encode, decode, findFFmpeg} = require('../scripts/video.cjs');
const {readProject} = require('../scripts/project.cjs');

const args = ['稿子.txt', '--out', '新目录'];
const project = ['project.json', '--out', '新目录'];

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vox-style-'));
  t.after(() => fs.rmSync(dir, {recursive: true, force: true}));
  const file = path.join(dir, 'project.json');
  const source = {title: '纸飞机', audio: 'voice.wav', captions: 'captions.srt'};
  fs.copyFileSync(path.resolve(__dirname, '../sample/voice.wav'), path.join(dir, source.audio));
  fs.writeFileSync(path.join(dir, source.captions), '1\n00:00:00,000 --> 00:00:00,600\n纸飞机飞起来了。\n');
  function write(fields = {}) { fs.writeFileSync(file, JSON.stringify({...source, ...fields})); }
  write();
  return {dir, file, write};
}

test('sketch 和 paperclip 可选横竖屏并关闭配乐，原有拼贴默认不变', () => {
  for (const [options, w, h, score] of [
    [[], 1080, 1920, true], [['--silent-score'], 1080, 1920, false],
    [['--style', 'collage', '--draft'], 540, 960, true],
    [['--style', 'sketch'], 1080, 1920, false],
    [['--style', 'sketch', '--landscape'], 1920, 1080, false],
    [['--style', 'sketch', '--landscape', '--draft'], 960, 540, false],
    [['--style', 'paperclip'], 1080, 1920, false],
    [['--style', 'paperclip', '--landscape'], 1920, 1080, false],
    [['--style', 'paperclip', '--landscape', '--draft'], 960, 540, false],
  ]) {
    const opts = parse([...args, ...options]);
    assert.deepEqual([opts.width, opts.height, opts.score], [w, h, score]);
  }
  assert.throws(() => parse([...args, '--landscape']), /横屏/);
  assert.throws(() => parse([...project, '--style', 'collage', '--landscape']), /横屏/);
  assert.throws(() => parse([...project, '--style', 'unknown']), /style/);
});

test('命令行覆盖工程设置，读取原工程时不写回文件', t => {
  const {file, write} = fixture(t);
  function settings(...flags) {
    const opts = parse([file, '--out', '新目录', ...flags]);
    const p = openProject(file, opts);
    return [p.style, p.orientation, renderOptions(p, opts)];
  }
  assert.deepEqual(settings(), ['collage', 'portrait', {width: 1080, height: 1920, score: true}]);
  assert.throws(() => settings('--landscape'), /横屏/);
  write({style: 'sketch', orientation: 'portrait'});
  assert.deepEqual(settings('--landscape', '--draft'), ['sketch', 'landscape', {width: 960, height: 540, score: false}]);
  assert.equal(settings('--style', 'collage')[2].score, true);
  assert.equal(settings('--style', 'collage', '--silent-score')[2].score, false);
  assert.deepEqual(settings(), ['sketch', 'portrait', {width: 1080, height: 1920, score: false}]);
  write({style: 'sketch', orientation: 'landscape'});
  assert.deepEqual(settings(), ['sketch', 'landscape', {width: 1920, height: 1080, score: false}]);
  assert.deepEqual(settings('--style', 'paperclip'), ['paperclip', 'landscape', {width: 1920, height: 1080, score: false}]);
  write({style: 'paperclip'});
  assert.deepEqual(settings('--landscape'), ['paperclip', 'landscape', {width: 1920, height: 1080, score: false}]);
  assert.deepEqual(settings(), ['paperclip', 'portrait', {width: 1080, height: 1920, score: false}]);
  write({style: 'wrong'});
  assert.throws(() => settings(), /style/);
  write({orientation: 'wide'});
  assert.throws(() => settings(), /orientation/);
});

test('纯文本生成的工程重渲染时保留风格、方向和相对路径', t => {
  const {file, write} = fixture(t);
  for (const style of ['sketch', 'paperclip']) for (const flags of [[], ['--landscape']]) {
    write();
    openProject(file, parse([...args, '--style', style, ...flags]));
    const p = readProject(file), source = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.equal(p.style, style);
    assert.equal(p.orientation, flags.length ? 'landscape' : 'portrait');
    assert.equal(source.audio, 'voice.wav');
    assert.equal(source.captions, 'captions.srt');
    assert.equal(source.scenes, undefined);
  }
});

test('旁白逐样本核对，手绘不加音乐和盖章声，拼贴仍可开关混音', t => {
  const {file, write} = fixture(t);
  write({style: 'sketch', scenes: [{from: 1, to: 1, stamp: '通过', hit: .1}]});
  const voice = decode(findFFmpeg(), readProject(file).audio);
  function samples(...flags) {
    const opts = parse([file, '--out', '新目录', ...flags]);
    return soundtrack(openProject(file, opts), voice.slice(), opts);
  }
  assert.deepEqual(samples(), voice);
  assert.deepEqual(samples('--landscape'), voice);
  assert.deepEqual(samples('--style', 'paperclip'), voice);
  assert.deepEqual(samples('--style', 'paperclip', '--landscape'), voice);
  assert.deepEqual(samples('--style', 'collage', '--silent-score'), voice);
  assert.notDeepEqual(samples('--style', 'collage'), voice);
});

function sceneReader(t) {
  const {file, dir, write} = fixture(t);
  function read(scene, style = 'paperclip') {
    write({style, scenes: [{from: 1, to: 1, ...scene}]});
    return readProject(file).scenes[0];
  }
  return {read, dir};
}

test('paperclip 沿用六种构图，四种新构图按需检查数据与风格', t => {
  const {read} = sceneReader(t);
  for (const layout of ['cover', 'hero', 'duel', 'quote', 'document', 'end']) {
    assert.equal(read({layout}).layout, layout);
  }
  for (const layout of ['chart', 'grid', 'flow', 'breakdown']) {
    assert.throws(() => read({layout}), /需要 (chart|grid|parts)/);
    for (const style of ['sketch', 'collage']) {
      assert.throws(() => read({layout}, style), /仅适用于 paperclip/);
    }
  }
  for (const ink of ['trace', 'wash']) {
    assert.equal(read({ink}).ink, ink);
    assert.equal(read({ink}, 'sketch').ink, ink);
    assert.throws(() => read({ink}, 'collage'), /ink/);
  }
  for (const camera of ['auto', 'pan', 'push', 'pull', 'overview']) {
    assert.equal(read({camera}).camera, camera);
  }
  assert.throws(() => read({ink: 'ink'}), /ink/);
  assert.throws(() => read({camera: 'slide'}), /camera/);
});

test('chart 校验标签、数值长度、非负数与单位，允许零值及小数', t => {
  const {read} = sceneReader(t);
  const chart = {labels: ['春', '夏'], values: [0, 1.2], unit: '米'};
  assert.deepEqual(read({layout: 'chart', chart}).chart, chart);
  const max = {labels: ['一', '二', '三', '四', '五'], values: [1, 2, 3, 4, 5]};
  assert.deepEqual(read({layout: 'chart', chart: max}).chart, max);
  for (const invalid of [
    {labels: ['一'], values: [1]}, {labels: Array(6).fill('天'), values: Array(6).fill(2)},
    {labels: ['\n', '二']}, {labels: ['一', 2]}, {values: [1]}, {values: [0, 0]},
    {values: [-1, 2]}, {values: ['2', 3]}, {values: [null, 2]}, {unit: 5}, {unit: 'A\nB'},
  ]) {
    assert.throws(() => read({layout: 'chart', chart: {...chart, ...invalid}}), /chart\./);
  }
  assert.throws(() => read({chart: null}), /chart/);
});

test('grid 检查行列和双向放大后的格子数量', t => {
  const {read} = sceneReader(t);
  for (const grid of [{cols: 1, rows: 1}, {cols: 16, rows: 12, factor: 2}, {cols: 12, rows: 7, factor: 3}]) {
    assert.deepEqual(read({layout: 'grid', grid}).grid, grid);
  }
  for (const grid of [{}, {cols: 0, rows: 2}, {cols: 17, rows: 1}, {cols: 3, rows: 13},
    {cols: 1, rows: 1.2}, {cols: 2, rows: 1, factor: 1}, {cols: 2, rows: 1, factor: '2'},
    {cols: 2, rows: 1, factor: null}, {cols: 12, rows: 8, factor: 3}]) {
    assert.throws(() => read({layout: 'grid', grid}), /grid/);
  }
});

test('flow 与 breakdown 支持内置物件和工程内图片，拒绝无效或外部图片', t => {
  const {read, dir} = sceneReader(t);
  const icon = path.join(dir, '图.jpg');
  fs.copyFileSync(path.resolve(__dirname, '../sample/cover.jpg'), icon);
  const plane = {object: 'plane', label: '起飞'};
  const local = {object: '图.jpg', label: '落地'};
  for (const layout of ['flow', 'breakdown']) {
    const scene = read({layout, parts: [plane, local]});
    assert.deepEqual(scene.parts, [plane, {...local, object: fs.realpathSync(icon)}]);
    assert.equal(read({layout, parts: Array(4).fill(plane)}).parts.length, 4);
    for (const parts of [[plane], Array(5).fill(plane), [plane, null], [plane, {label: '楼顶'}],
      [plane, {...local, label: ' '}], [plane, {...local, object: 'https://example.invalid/a.png'}],
      [plane, {...local, object: icon}], [plane, {...local, object: 'voice.wav'}]]) {
      assert.throws(() => read({layout, parts}), /parts|本地/);
    }
  }
});

test('手绘镜头保留物件、标题重点、英文和背景，拒绝无效值', t => {
  const {file, write} = fixture(t);
  function scene(changes) {
    write({style: 'sketch', scenes: [{from: 1, to: 1, heading: '纸飞机的故事',
      focus: '飞机', en: 'PAPER PLANE', object: 'plane', ...changes}]});
    return readProject(file).scenes[0];
  }
  for (const setting of [undefined, 'sky', 'window', 'book', 'open', 'plain']) {
    const s = scene({setting});
    assert.deepEqual([s.object, s.focus, s.en, s.setting], ['plane', '飞机', 'PAPER PLANE', setting]);
  }
  assert.throws(() => scene({setting: 'unknown'}), /setting/);
  assert.throws(() => scene({focus: '未出现'}), /focus/);
  assert.throws(() => scene({focus: 5}), /focus/);
  assert.throws(() => scene({en: ['bad']}), /en/);
});

test('纯文本配音参数和草稿尺寸', () => {
  const opts = parse([...args, '--voice', 'r8', '--engine', 'cpu', '--title', '给纸飞机的信',
    '--model', '本机模型', '--speed', '1.5', '--draft', '--silent-score']);
  assert.equal(opts.text, true);
  assert.equal(opts.width, 540);
  assert.equal(opts.score, false);
  assert.equal(opts.engine, 'cpu');
  assert.deepEqual(opts.speechArgs, ['--speed', '1.5', '--voice', 'r8', '--model',
    path.resolve('本机模型'), '--title', '给纸飞机的信']);
  assert.equal(parse(project).width, 1080);
  assert.equal(parse(project).score, true);
  assert.equal(parse(project).text, false);
  assert.equal(parse(['-h']).help, true);
});

test('拒绝无效选项、缺失参数、对现成音频再次指定配音', () => {
  for (const bad of [[], ['稿子.txt'], ['x.md', '--out', 'dir'], [...args, '--bad'],
    [...args, '--speed', 'NaN'], [...args, '--speed', '2.1'], [...args, '--voice', 'r9'],
    [...args, '--engine', 'cuda'], [...project, '--speed', '1.2'], [...project, '--title', '改名']]) {
    assert.throws(() => parse(bad));
  }
});

test('不覆盖已有目录', async () => {
  const input = path.resolve(__dirname, '../package.json');
  await assert.rejects(main([input, '--out', __dirname]), /空目录/);
});

test('尾字幕限制与最后一个镜头对齐', () => {
  const p = {cues: [{end: 2.3}], scenes: [{start: 0, end: 1}, {start: 1, end: 2.3}]};
  syncDuration(p, 2);
  assert.equal(p.scenes[1].end, 2);
  assert.throws(() => syncDuration(p, 1.99), /尾字幕/);
  syncDuration(p, 3.2);
  assert.equal(p.scenes[1].end, 3.2);
  p.scenes[1].start = 4;
  assert.throws(() => syncDuration(p, 3.2), /镜头/);
});

test('编码器不可用时正常报错', async () => {
  const paint = () => ({data: () => Buffer.alloc(90 * 160 * 4)});
  await assert.rejects(encode(path.join(__dirname, 'missing-ffmpeg'),
    {paint, width: 90, title: '错误测试', duration: .1, mixFile: 'missing', output: 'unused'}),
    {code: 'ENOENT'});
});

for (const landscape of [false, true]) {
  test((landscape ? '横屏' : '默认竖屏') + '真实编码保留时长、声轨和帧次序', async t => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'vox-cli-'));
    t.after(() => fs.rmSync(folder, {recursive: true, force: true}));
    const mixFile = path.join(folder, 'mix.f32le'), output = path.join(folder, '测试.mp4');
    const duration = .3;
    fs.writeFileSync(mixFile, Float32Array.from({length: 48000 * duration}, (_, i) => .2 * Math.sin(i / 18)));
    const [width, height] = landscape ? [160, 90] : [90, 160];
    const frame = Buffer.alloc(width * height * 4);
    const paint = time => ({data: () => frame.fill(Buffer.from([time * 800, 0, 0, 255]))});
    const ffmpeg = findFFmpeg();
    await encode(ffmpeg, {paint, width, height: landscape ? height : undefined, title: '纸飞机', duration, mixFile, output});
    const decoded = decode(ffmpeg, output);
    assert.ok(Math.abs(decoded.length / 48000 - duration) < .05);
    assert.ok(decoded.some(sample => Math.abs(sample) > .05));
    const result = require('node:child_process').spawnSync(ffmpeg,
      ['-v', 'error', '-i', output, '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1']);
    assert.equal(result.status, 0, result.stderr.toString());
    const stride = width * height * 3;
    assert.equal(result.stdout.length, 9 * stride);
    for (let i = 1; i < 9; i++) assert.ok(result.stdout[i * stride] > result.stdout[(i - 1) * stride]);
  });
}
