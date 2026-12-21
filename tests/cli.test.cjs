'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {parse, main, syncDuration, encode, decode, findFFmpeg} = require('../scripts/video.cjs');

const args = ['稿子.txt', '--out', '新目录'];
const project = ['project.json', '--out', '新目录'];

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

test('真实编码测试保留时长、声轨和帧次序', async t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'vox-cli-'));
  t.after(() => fs.rmSync(folder, {recursive: true, force: true}));
  const mixFile = path.join(folder, 'mix.f32le'), output = path.join(folder, '测试.mp4');
  const duration = .3;
  fs.writeFileSync(mixFile, Float32Array.from({length: 48000 * duration}, (_, i) => .2 * Math.sin(i / 18)));
  const width = 90, frame = Buffer.alloc(width * 160 * 4);
  const paint = time => ({data: () => frame.fill(Buffer.from([time * 800, 0, 0, 255]))});
  const ffmpeg = findFFmpeg();
  await encode(ffmpeg, {paint, width, title: '纸飞机', duration, mixFile, output});
  const decoded = decode(ffmpeg, output);
  assert.ok(Math.abs(decoded.length / 48000 - duration) < .05);
  assert.ok(decoded.some(sample => Math.abs(sample) > .05));
  const result = require('node:child_process').spawnSync(ffmpeg,
    ['-v', 'error', '-i', output, '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1']);
  assert.equal(result.status, 0, result.stderr.toString());
  const stride = 90 * 160 * 3;
  assert.equal(result.stdout.length, 9 * stride);
  for (let i = 1; i < 9; i++) assert.ok(result.stdout[i * stride] > result.stdout[(i - 1) * stride]);
});
