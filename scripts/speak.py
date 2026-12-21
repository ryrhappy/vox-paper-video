#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = [
#   "mlx-audio==0.6.12; sys_platform == 'darwin' and platform_machine == 'arm64'",
#   "mlx==0.33.0; sys_platform == 'darwin' and platform_machine == 'arm64'",
#   "numpy==2.5.5; sys_platform == 'darwin' and platform_machine == 'arm64'",
#   "soundfile==0.14.0; sys_platform == 'darwin' and platform_machine == 'arm64'",
#   "transformers==5.27.1; sys_platform == 'darwin' and platform_machine == 'arm64'",
# ]
# ///
"""将 UTF-8 口播稿合成为本地中文旁白、句级字幕和视频工程。"""
import argparse
import json
import os
import platform
import re
import shutil
import subprocess
import tempfile
from pathlib import Path

VOICE = Path(__file__).resolve().parents[1] / "assets" / "voice"
MODEL = "mlx-community/Qwen3-TTS-12Hz-1.7B-Base-4bit"
REVISION = "37e955a1deb861c088ae5f3a67043185f3d1a60c"
RATE = 24000


def phrases(text, width):
    """优先在标点处分段，避免吞掉标点或把小数、英文缩写拆开。"""
    while len(text) > width:
        candidates = [m.end() for m in re.finditer(r'[，、；：,;：。！？!?\s]+[”’」』）】]*', text)]
        soft = [n for n in candidates if width // 2 <= n <= width]
        cut = soft[-1] if soft else width
        if not soft:
            for n in range(width, width // 2, -1):
                if not (re.match(r'[A-Za-z0-9._]', text[n - 1]) and
                        re.match(r'[A-Za-z0-9._%]', text[n])):
                    cut = n
                    break
        while cut < len(text) and text[cut] in '，、；：,;。！？!?…”’」』）】':
            cut += 1
        if len(text) - cut < 3:
            break
        yield text[:cut]
        text = text[cut:]
    if text:
        yield text


def sentences(text):
    for line in text.splitlines():
        # 单个换行也可用于指定呼吸点。保留中文引号及英文小数点。
        for m in re.finditer(r'.+?(?:[。！？!?]+[”’」』）】]*|$)', line.strip()):
            yield from phrases(m.group().strip(), 52)


def timestamp(ms):
    return f"{ms // 3600000:02}:{ms // 60000 % 60:02}:{ms // 1000 % 60:02},{ms % 1000:03}"


def boundaries(audio, chunks):
    """用朗读长度估算分界，再向最近的低能量停顿吸附，结果是样本索引。"""
    import numpy as np
    step = RATE // 100
    rms = np.sqrt(np.mean(audio[:len(audio) // step * step].reshape(-1, step)**2, axis=1))
    weights = [sum(.32 if c.isspace() else .6 if c.isascii() else 1 for c in s)
               for s in chunks]
    result = [0]
    for i in range(1, len(chunks)):
        center = len(rms) * sum(weights[:i]) / sum(weights)
        margin = min(45, len(rms) // (3 * len(chunks)))
        left = max(result[-1] // step + 1, round(center) - margin)
        right = min(len(rms), round(center) + margin + 1)
        if right <= left:
            raise ValueError("合成音频过短，请检查这一句的读法。")
        score = rms[left:right] + .028 * abs(np.arange(left, right) - center) / max(margin, 1)
        result.append((left + int(np.argmin(score))) * step)
    return result + [len(audio)]


def synthesize(model, paragraph, reference, transcript, seed, speed, ffmpeg):
    import mlx.core as mx
    import numpy as np
    mx.random.seed(seed)
    parts = list(model.generate(
        text=paragraph, ref_audio=str(reference), ref_text=transcript,
        lang_code="chinese", temperature=.77, top_k=42, top_p=.94,
        repetition_penalty=1.05, max_tokens=64 + len(paragraph) * 6,
    ))
    if not parts or any(x.sample_rate != RATE for x in parts):
        raise ValueError("未得到 24 kHz 音频，请检查模型和参考音频。")
    raw = np.concatenate([np.asarray(x.audio, dtype="<f4").reshape(-1) for x in parts])
    mx.clear_cache()
    return normalize(raw, speed, ffmpeg)


def normalize(raw, speed, ffmpeg):
    """24 kHz 单声道波形，变速后再修剪静音和校准响度。"""
    import numpy as np
    raw = np.array(raw, dtype="<f4", copy=True).reshape(-1)
    if not raw.size or not np.isfinite(raw).all() or np.max(np.abs(raw)) < 1e-5:
        raise ValueError("旁白为空，请更换声样或将特殊符号换成中文读法。")
    # 留出字头、尾音和变速滤镜缓冲，避免首尾吞字。
    raw /= np.max(np.abs(raw))
    raw = np.pad(raw, (0, RATE // 10))
    if speed != 1:
        fmt = ["-f", "f32le", "-ar", str(RATE), "-ac", "1"]
        proc = subprocess.run([ffmpeg, "-v", "error", *fmt, "-i", "pipe:0",
                               "-af", f"atempo={speed}", *fmt, "pipe:1"],
                              input=raw.tobytes(), stdout=subprocess.PIPE, check=True)
        raw = np.frombuffer(proc.stdout, dtype="<f4")
    active = np.flatnonzero(abs(raw) > .012)
    if not len(active):
        raise ValueError("合成结果为静音。")
    a = raw[max(0, active[0] - RATE // 16):active[-1] + RATE // 12].copy()
    if len(a) < RATE // 8:
        raise ValueError("合成音频过短，请合并短句或调整读法。")
    a *= min(.94 / abs(a).max(), .128 / np.sqrt(np.mean(a**2)))
    fade = np.linspace(0, 1, RATE // 120)
    a[:len(fade)] *= fade
    a[-len(fade):] *= fade[::-1]
    return a


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("script", type=Path, help="UTF-8 纯文本，每行一段口播")
    parser.add_argument("--out", required=True, type=Path, help="新建或空目录")
    parser.add_argument("--title", help="工程标题，默认使用稿件文件名")
    parser.add_argument("--speed", type=float, default=1.2, help="0.5 到 2.0，默认 1.2")
    parser.add_argument("--seed", type=int, default=211)
    parser.add_argument("--model", type=Path, help="本地 MLX Qwen3-TTS Base 模型目录")
    refs = parser.add_mutually_exclusive_group()
    refs.add_argument("--voice", choices=["r7", "r8"], default="r7")
    refs.add_argument("--reference", type=Path, help="已授权的 WAV 声样")
    parser.add_argument("--transcript", type=Path, help="与自备声样逐字一致的文本文件")
    args = parser.parse_args()
    if platform.system() != "Darwin" or platform.machine() != "arm64":
        parser.error("本脚本使用 Apple Silicon 的 MLX。也可直接导入已录制的音频和字幕。")
    if not .5 <= args.speed <= 2:
        parser.error("--speed 范围为 0.5 到 2.0")
    if bool(args.reference) != bool(args.transcript):
        parser.error("--reference 和 --transcript 需要一起提供")
    ref = (args.reference or VOICE / f"{args.voice}.wav").resolve()
    transcript = (args.transcript or VOICE / f"{args.voice}.txt").read_text(encoding="utf-8-sig").strip()
    if not ref.is_file() or not transcript:
        parser.error("缺少参考音频或对应文字")
    ffmpeg = shutil.which(os.environ.get("FFMPEG_PATH") or "ffmpeg")
    if args.speed != 1 and not ffmpeg:
        parser.error("变速需要 FFmpeg。可设置 FFMPEG_PATH 为可执行文件路径。")
    source = args.script.read_text(encoding="utf-8-sig")
    parts = list(sentences(source))
    if not parts or any(not re.search(r'\w', p) for p in parts):
        parser.error("请提供可朗读的纯文本，去掉单独成行的符号。")
    if args.out.exists() and (not args.out.is_dir() or any(args.out.iterdir())):
        parser.error("输出目录非空，请换用新的 --out 目录。")
    if args.model:
        if not (args.model / "config.json").is_file():
            parser.error("--model 需要指向包含 config.json 的本地模型目录")
        os.environ["HF_HUB_OFFLINE"] = "1"
    os.environ.setdefault("TOKENIZERS_PARALLELISM", "false")
    os.environ.setdefault("HF_HUB_DISABLE_TELEMETRY", "1")
    from mlx_audio.tts.utils import load_model

    print("加载本地模型…" if args.model else "加载模型，首次运行将下载约 2.3 GB 权重…", flush=True)
    model = load_model(args.model.resolve()) if args.model else load_model(MODEL, revision=REVISION)

    def generate(i, part):
        return synthesize(model, part, ref, transcript, args.seed + i, args.speed, ffmpeg)

    save_project(args, parts, generate)


def save_project(args, parts, generate):
    """逐句调用合成器，按实际音长拼接并写出三个文件。"""
    import numpy as np
    import soundfile as sf
    args.out.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=args.out.parent) as tmp:
        work = Path(tmp)
        subtitles = []
        cursor = 0
        with sf.SoundFile(work / "voice.wav", "w", RATE, 1, subtype="PCM_16") as dst:
            for i, part in enumerate(parts):
                print(f"合成 {i + 1}/{len(parts)}", flush=True)
                samples = generate(i, part)
                gap = .55 if i + 1 == len(parts) else .25 / args.speed
                samples = np.pad(samples, (0, round(RATE * gap)))
                chunks = list(phrases(part, 15))
                cuts = boundaries(samples, chunks)
                for line, beg, end in zip(chunks, cuts, cuts[1:]):
                    t0, t1 = [timestamp(round((cursor + p) * 1000 / RATE)) for p in (beg, end)]
                    subtitles.append(f"{len(subtitles) + 1}\n{t0} --> {t1}\n{line.strip()}\n")
                dst.write(samples)
                cursor += len(samples)
        (work / "captions.srt").write_text("\n".join(subtitles), encoding="utf-8")
        project = dict(title=args.title or args.script.stem, audio="voice.wav", captions="captions.srt")
        (work / "project.json").write_text(json.dumps(project, indent=2, ensure_ascii=False) + "\n",
                                           encoding="utf-8")
        args.out.mkdir(exist_ok=True)
        for file in ("voice.wav", "captions.srt", "project.json"):
            (work / file).rename(args.out / file)
    print(f"{args.out / 'project.json'} · {cursor / RATE:.2f} 秒 · {len(subtitles)} 条字幕")


if __name__ == "__main__":
    main()
