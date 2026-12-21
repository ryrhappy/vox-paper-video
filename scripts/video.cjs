'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {parseArgs} = require('node:util');
const {spawn, spawnSync} = require('node:child_process');

const SR = 48000, FPS = 30;
const HELP = `用法
  node scripts/video.cjs project.json --out 新目录 [--draft] [--silent-score]
  node scripts/video.cjs 稿件.txt --out 新目录 [--draft] [--silent-score]
      [--title 标题] [--voice r7|r8] [--speed 1.2] [--engine cpu|mlx] [--model 模型目录]

默认输出 1080×1920、30 帧每秒。--draft 使用 540×960。--silent-score 仅保留旁白。
纯文本配音需要 uv，Apple 芯片 Mac 默认使用 mlx，其他平台默认使用 cpu。`;

function parse(argv) {
  const spoken = ['engine', 'title', 'voice', 'speed', 'model'];
  const {values, positionals} = parseArgs({
    args: argv, allowPositionals: true, options: {
      ...Object.fromEntries(['out', ...spoken].map(key => [key, {type: 'string'}])),
      draft: {type: 'boolean'}, 'silent-score': {type: 'boolean'}, help: {type: 'boolean', short: 'h'},
    },
  });
  if (values.help) return {help: true};
  if (positionals.length !== 1 || !values.out?.trim()) throw Error(HELP);
  const input = path.resolve(positionals[0]);
  const ext = path.extname(input).toLowerCase();
  if (!['.json', '.txt'].includes(ext)) throw Error('输入文件须为 .json 或 .txt');
  const text = ext === '.txt';
  if (!text && spoken.some(key => values[key] !== undefined)) {
    throw Error('配音选项只适用于 .txt，已有音频的项目请直接修改 project.json。');
  }
  const engine = values.engine ?? (process.platform === 'darwin' && process.arch === 'arm64' ? 'mlx' : 'cpu');
  if (!['mlx', 'cpu'].includes(engine)) throw Error('--engine 须为 cpu 或 mlx');
  if (!['r7', 'r8'].includes(values.voice ?? 'r7')) throw Error('--voice 须为 r7 或 r8');
  const speed = Number(values.speed ?? 1.2);
  if (!(speed >= .5 && speed <= 2)) throw Error('--speed 范围为 0.5 到 2.0');
  if (values.model !== undefined && !values.model.trim()) throw Error('--model 需要指定本地模型目录');
  const speechArgs = ['--speed', String(speed), '--voice', values.voice ?? 'r7'];
  if (values.model) speechArgs.push('--model', path.resolve(values.model));
  if (values.title) speechArgs.push('--title', values.title);
  return {input, text, engine, speechArgs, out: path.resolve(values.out),
    width: values.draft ? 540 : 1080, score: !values['silent-score']};
}

function findFFmpeg() {
  const custom = process.env.FFMPEG_PATH;
  if (spawnSync(custom || 'ffmpeg', ['-version'], {stdio: 'ignore'}).status === 0) return custom || 'ffmpeg';
  if (custom) throw Error('FFMPEG_PATH 指定的程序不可用，请检查路径。');
  try { return require('@ffmpeg-installer/ffmpeg').path; }
  catch { throw Error('找不到 FFmpeg，请先在 Skill 目录执行 npm ci 或设置 FFMPEG_PATH。'); }
}

function narrate({out, engine, input, speechArgs}, ffmpeg) {
  const source = path.join(out, 'source');
  const script = path.join(__dirname, engine === 'mlx' ? 'speak.py' : 'speak_cpu.py');
  const result = spawnSync('uv', ['run', '--python', '3.12', script, input, '--out', source, ...speechArgs],
    {stdio: 'inherit', env: {...process.env, FFMPEG_PATH: ffmpeg, PYTHONDONTWRITEBYTECODE: '1'}});
  if (result.error?.code === 'ENOENT') throw Error('请先安装 uv，或传入已配好音的 project.json。');
  if (result.error) throw result.error;
  if (result.status !== 0) throw Error('合成旁白失败，请检查上面的配音日志。');
  return path.join(source, 'project.json');
}

function decode(ffmpeg, audio) {
  const result = spawnSync(ffmpeg, ['-v', 'error', '-nostdin', '-protocol_whitelist', 'file',
    '-i', audio, '-map', '0:a:0', '-f', 'f32le', '-ar', String(SR), '-ac', '1', 'pipe:1'],
    {maxBuffer: 256 * 1024 * 1024});
  if (result.error) throw result.error;
  if (result.status !== 0 || !result.stdout.length) throw Error('无法解码旁白 ' + result.stderr.toString().trim());
  const b = result.stdout;
  return new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4);
}

function syncDuration(project, duration) {
  const over = project.cues.at(-1).end - duration;
  if (over > .300001) throw Error(`尾字幕超出音频 ${over.toFixed(3)} 秒，请检查旁白与字幕是否匹配。`);
  if (project.scenes.at(-1).start >= duration) throw Error('最后一个镜头的起点超出音频范围。');
  project.scenes.at(-1).end = duration;
}

async function encode(ffmpeg, {paint, width, title, duration, mixFile, output}) {
  const height = width * 16 / 9;
  const encoder = spawn(ffmpeg, ['-v', 'error', '-n', '-f', 'rawvideo', '-pix_fmt', 'rgba',
    '-s', `${width}x${height}`, '-r', String(FPS), '-i', 'pipe:0',
    '-f', 'f32le', '-ar', String(SR), '-ac', '1', '-i', mixFile,
    '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'libx264', '-crf', '17', '-preset', 'veryfast',
    '-threads', '6', '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
    '-colorspace', 'bt709', '-color_trc', 'bt709', '-color_primaries', 'bt709',
    '-c:a', 'aac', '-b:a', '192k', '-ar', String(SR), '-ac', '2',
    '-movflags', '+faststart', '-metadata', 'title=' + title, output],
    {stdio: ['pipe', 'ignore', 'inherit']});
  let failure;
  encoder.on('error', err => { failure = err; });
  encoder.stdin.on('error', err => { failure ??= err; });
  const closed = new Promise(resolve => encoder.once('close', resolve));
  try {
    const frames = Math.ceil(duration * FPS);
    for (let i = 0; i < frames; i++) {
      if (failure) throw failure;
      const rgba = paint(i / FPS).data();
      if (rgba.length !== width * height * 4) throw Error('画布尺寸与输出尺寸不符。');
      // Keep at most one frame in flight, even if the renderer reuses the same canvas.
      await new Promise((resolve, reject) => {
        encoder.stdin.write(rgba, err => err ? reject(err) : resolve());
      });
      if ((i + 1) % (FPS * 5) === 0) console.log(`已渲染 ${i + 1} / ${frames} 帧`);
    }
    encoder.stdin.end();
    const status = await closed;
    if (failure) throw failure;
    if (status !== 0) throw Error('FFmpeg 编码失败，请检查上面的错误信息。');
  } catch (err) {
    encoder.stdin.destroy();
    encoder.kill();
    await closed;
    throw failure ?? err;
  }
}

async function main(argv) {
  const opts = parse(argv);
  if (opts.help) return console.log(HELP);
  const {out, width, score} = opts;
  if (!fs.statSync(opts.input).isFile()) throw Error('请输入文件路径。');
  if (fs.existsSync(out) && (!fs.statSync(out).isDirectory() || fs.readdirSync(out).length)) {
    throw Error('--out 需要新目录或空目录，请保留已有成片。');
  }
  const ffmpeg = findFFmpeg();
  const project = require('./project.cjs').readProject(opts.text ? narrate(opts, ffmpeg) : opts.input);
  const pcm = decode(ffmpeg, project.audio);
  const duration = pcm.length / SR;
  syncDuration(project, duration);
  const mixed = require('./sound.cjs')({pcm, scenes: project.scenes, music: score, foley: score});
  const paint = await require('./art.cjs').renderer(project, width);
  fs.mkdirSync(out, {recursive: true});
  const work = fs.mkdtempSync(path.join(out, '.render-'));
  try {
    const mixFile = path.join(work, 'mix.f32le');
    fs.writeFileSync(mixFile, mixed);
    fs.writeFileSync(path.join(work, 'cover.jpg'), paint(0, true).toBuffer('image/jpeg', 96));
    fs.copyFileSync(project.captions, path.join(work, 'captions.srt'));
    await encode(ffmpeg, {paint, width, title: project.title, duration, mixFile, output: path.join(work, 'video.mp4')});
    for (const name of ['cover.jpg', 'captions.srt', 'video.mp4']) {
      fs.copyFileSync(path.join(work, name), path.join(out, name), fs.constants.COPYFILE_EXCL);
    }
    console.log(`${path.join(out, 'video.mp4')} · ${duration.toFixed(2)} 秒 · ${width}×${width * 16 / 9} · 30 fps`);
  } finally {
    fs.rmSync(work, {recursive: true, force: true});
  }
}

module.exports = {parse, main, syncDuration, encode, decode, findFFmpeg};
if (require.main === module) main(process.argv.slice(2)).catch(err => {
  console.error('生成失败：' + err.message);
  process.exitCode = 1;
});
