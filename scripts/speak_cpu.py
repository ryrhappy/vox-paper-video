#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.12,<3.13"
# dependencies = [
#   "numpy==2.5.5",
#   "sherpa-onnx==2.0.4",
#   "soundfile==0.14.0",
# ]
# ///
"""用本机 CPU 和 ZipVoice 生成中文口播、字幕及视频工程。"""
import argparse
import hashlib
import os
from pathlib import Path
import re
import shutil
import tarfile
import tempfile
from urllib.request import urlopen

import numpy as np
import sherpa_onnx as sherpa
import soundfile as sf

from speak import RATE, VOICE, normalize, save_project, sentences

BASE = "https://github.com/k2-fsa/sherpa-onnx/releases/download/"
NAME = "sherpa-onnx-zipvoice-distill-int8-zh-en-emilia"
CACHE = Path.home() / ".cache" / "vox-paper-video" / "zipvoice-v1"
ARCHIVE = f"{NAME}.tar.bz2"
FILES = {
    ARCHIVE: ("tts-models", 109162785, "77219c8b40f4ee8d73a7f902305ff6c1128ef9b54461c41b4ca6ed890b6c2803"),
    "vocos_24khz.onnx": ("vocoder-models", 54157409, "bcb3b970e384161c4d634f0bb9e999ff1c471b34c9bc0b1049a5014065ed3cc0"),
    "lexicon-en-us.txt": ("tts-models", 6305773, "8b67ae549a465eee78f92ecb74644ad90c3c58ce65f19c68baf85878a10ef73a"),
}
WEIGHTS = {
    "encoder.int8.onnx": "f2de9a761a85e5ddd125dee6e05bad1c7ee92c11b83b4d775dab216a6aa41379",
    "decoder.int8.onnx": "3cc2e08a96610d7ea1b227398e97cdbbe0414499741d3aec0b8113db2a2ab251",
    "lexicon.txt": "c94b049d970e971acdc2a7e5e7b23ca594222a9d640e417c711f2ad1e7bb7d46",
    "tokens.txt": "ce98c1afc5f7a20c2484dffdd68a1fff0a4a2cc707328833750c4476c37cdbda",
}


def valid(path, expected):
    if not path.is_file():
        return False
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest() == expected


def obtain(folder, name, offline):
    release, size, digest = FILES[name]
    path = folder / name
    if valid(path, digest):
        return path
    url = f"{BASE}{release}/{name}"
    if offline:
        raise ValueError(f"--model 离线目录缺少或损坏 {name}，请核对 {url}")
    print(f"下载 {name} ({size / 1e6:.1f} MB)", flush=True)
    with tempfile.TemporaryDirectory(dir=folder) as work:
        tmp = Path(work) / name
        with urlopen(url, timeout=90) as response, tmp.open("wb") as target:
            while chunk := response.read(1024 * 512):
                if target.tell() + len(chunk) > size:
                    raise ValueError(f"{name} 文件长度异常")
                target.write(chunk)
        if tmp.stat().st_size != size or not valid(tmp, digest):
            raise ValueError(f"{name} 下载不完整或校验失败，请重试。")
        tmp.replace(path)
    return path


def prepare(folder, offline):
    if offline and not folder.is_dir():
        raise ValueError("--model 必须指向离线模型目录。")
    folder.mkdir(parents=True, exist_ok=True)
    for name in ("vocos_24khz.onnx", "lexicon-en-us.txt"):
        obtain(folder, name, offline)
    if all(valid(folder / name, digest) for name, digest in WEIGHTS.items()):
        return
    if offline:
        for name, digest in WEIGHTS.items():
            dest = folder / name
            if dest.exists() and not valid(dest, digest):
                raise ValueError(f"--model 目录中 {name} 的校验不符。请另建空目录放置三份原始下载。")
    archive = obtain(folder, ARCHIVE, offline)
    # Stream only the four allowlisted, regular members into fixed local names.
    with tempfile.TemporaryDirectory(dir=folder) as work, tarfile.open(archive, "r|bz2") as tar:
        wanted = {f"{NAME}/{file}": file for file in WEIGHTS}
        for entry in tar:
            name = wanted.pop(entry.name, None)
            if not name:
                continue
            if not entry.isfile() or not 0 < entry.size <= 130_000_000:
                raise ValueError(f"不符合预期的模型文件 {name}")
            tmp = Path(work) / name
            with tar.extractfile(entry) as src, tmp.open("wb") as dst:
                shutil.copyfileobj(src, dst)
            if not valid(tmp, WEIGHTS[name]):
                raise ValueError(f"解包校验失败 {name}")
            tmp.replace(folder / name)
        if wanted:
            raise ValueError(f"压缩包缺少 {', '.join(wanted.values())}")


def load_engine(folder):
    config = sherpa.OfflineTtsConfig(model=sherpa.OfflineTtsModelConfig(
        zipvoice=sherpa.OfflineTtsZipvoiceModelConfig(
            encoder=str(folder / "encoder.int8.onnx"),
            decoder=str(folder / "decoder.int8.onnx"),
            tokens=str(folder / "tokens.txt"),
            lexicon=",".join(str(folder / name) for name in ("lexicon.txt", "lexicon-en-us.txt")),
            vocoder=str(folder / "vocos_24khz.onnx"),
        ),
        num_threads=min(5, os.cpu_count() or 2),
        provider="cpu",
    ))
    if not config.validate():
        raise ValueError("ZipVoice 模型配置无效。")
    return sherpa.OfflineTts(config)


def speakable(text):
    # The Mandarin lexicon expects Chinese characters. Retain the original in SRT.
    digits = "零一二三四五六七八九"

    def number(m):
        raw, suffix = m.groups()
        left, dot, right = raw.partition(".")
        if suffix == "年" or len(left) > 4 or left.startswith("0"):
            value = "".join(digits[int(c)] for c in left)
        else:
            value = ""
            for i, c in enumerate(left):
                if c == "0":
                    if left[i:].strip("0") and not value.endswith("零"):
                        value += "零"
                else:
                    value += digits[int(c)] + ("", "十", "百", "千")[len(left)-i-1]
            if value.startswith("一十"):
                value = value[1:]
        if dot:
            value += "点" + "".join(digits[int(c)] for c in right)
        return ("百分之" + value) if suffix in ("%", "％") else (value + suffix)

    text = re.sub(r"([0-9]+(?:\.[0-9]+)?)([%％年]?)", number, text)
    return re.sub(r"([a-zA-Z]+)", r" \1 ", text).replace("“", "").replace("”", "").strip()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("script", type=Path, help="UTF-8 纯文本口播稿")
    parser.add_argument("--out", type=Path, required=True, help="新建或空目录")
    parser.add_argument("--speed", type=float, default=1.2)
    parser.add_argument("--title")
    parser.add_argument("--model", type=Path, help="指定离线模型目录，禁用模型下载")
    refs = parser.add_mutually_exclusive_group()
    refs.add_argument("--voice", choices=["r7", "r8"], default="r7")
    refs.add_argument("--reference", type=Path, help="自备有使用许可的 WAV 录音")
    parser.add_argument("--transcript", type=Path, help="与自备录音逐字对应的文本文件")
    args = parser.parse_args()
    if not .5 <= args.speed <= 2:
        parser.error("--speed 范围为 0.5 到 2.0")
    if bool(args.reference) != bool(args.transcript):
        parser.error("--reference 和 --transcript 需要一起提供")
    if args.out.exists() and (not args.out.is_dir() or any(args.out.iterdir())):
        parser.error("输出目录非空，请换用新的 --out 目录。")
    ffmpeg = shutil.which(os.environ.get("FFMPEG_PATH") or "ffmpeg")
    if args.speed != 1 and not ffmpeg:
        parser.error("变速需要 FFmpeg。可设置 FFMPEG_PATH 为可执行文件路径。")
    parts = list(sentences(args.script.read_text(encoding="utf-8-sig")))
    if not parts or any(not re.search(r"\w", s) for s in parts):
        parser.error("请提供可朗读的纯文本，去掉单独成行的符号。")
    ref = args.reference or VOICE / f"{args.voice}.wav"
    transcript = (args.transcript or VOICE / f"{args.voice}.txt").read_text(encoding="utf-8-sig").strip()
    ref_audio, sr = sf.read(ref, dtype="float32", always_2d=True)
    if not transcript or not sr <= len(ref_audio) <= sr * 30 or not np.isfinite(ref_audio).all():
        parser.error("请提供 1 到 30 秒的有效声样及其文本。")
    mono = ref_audio.mean(axis=1)
    if np.max(np.abs(mono)) < 1e-4:
        parser.error("参考录音为静音，请提供清晰的单人录音。")
    config = sherpa.GenerationConfig()
    config.reference_audio = mono
    config.reference_text = transcript
    config.reference_sample_rate = sr
    config.num_steps = 7
    config.extra = {"min_char_in_sentence": "70"}
    folder = (args.model or CACHE).resolve()
    if "," in str(folder):
        parser.error("模型目录不可包含英文逗号，词典用它分隔路径。")
    prepare(folder, args.model is not None)
    engine = load_engine(folder)

    def generate(i, part):
        audio = engine.generate(speakable(part), config)
        if audio.sample_rate != RATE:
            raise ValueError(f"第 {i + 1} 句未生成 24 kHz 音频，请检查模型和文本。")
        return normalize(np.array(audio.samples, dtype="<f4"), args.speed, ffmpeg)

    save_project(args, parts, generate)


if __name__ == "__main__":
    try:
        main()
    except (ValueError, RuntimeError, OSError, tarfile.TarError) as error:
        raise SystemExit(f"配音失败：{error}") from error
