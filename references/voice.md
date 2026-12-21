# 在 Apple Silicon Mac 上合成中文旁白

从 Skill 根目录运行。需要原生 arm64 终端、[uv](https://docs.astral.sh/uv/) 和 FFmpeg。脚本的 Python 依赖由 uv 隔离安装。第一次运行会下载 [Qwen3-TTS 1.7B Base 4bit](https://huggingface.co/mlx-community/Qwen3-TTS-12Hz-1.7B-Base-4bit) 约 2.3 GB 权重，首次加载可能较慢。文字、参考音频和推理均在本机处理。

准备 UTF-8 纯文本口播稿。只写要念的内容，标题、镜头说明和 Markdown 标记留在稿件外。中文句末标点和换行会断句。建议先用一两句试音，确认停顿、数字和专名读音后再处理全文。

```bash
printf '翻开一张纸，地图就展开了。\n这条线，从哪里来？\n' > sample.txt
uv run --python 3.12 scripts/speak.py sample.txt --out take-01 --title "纸上的地图"
```

生成的 `take-01/project.json` 可供视频渲染器读取。其相邻文件 `voice.wav` 是 24 kHz 单声道旁白，`captions.srt` 对应实际合成时长。长句内部的短字幕依据字数和音频停顿估算，需试听并按需校正。字幕沿用输入文字，模型有可能漏字、重读或误读。输出请使用新建或空目录。

- 默认 `--voice r7` 适合普通叙述，`--voice r8` 可试连读。两者来自同一位授权者。生成内容是合成语音，请勿冒称本人录制或为观点背书。
- 默认 `--speed 1.2` 会同步处理旁白和字幕。需要保留原速时传 `--speed 1`。可用范围 0.5 到 2。通过环境变量 `FFMPEG_PATH` 指定可执行文件路径，或把 `ffmpeg` 加到 PATH。
- 试另一次读法可更换 `--seed`，例如 `--seed 710`。已给出自有旁白的项目直接使用那份录音和时间轴，避免重复变速。
- 已有完整模型时传 `--model ./models/qwen3-tts`，路径需包含 `config.json`、主权重和 `speech_tokenizer/`。Python 和依赖已缓存后可使用 `uv run --offline --python 3.12` 搭配此参数离线运行。

自备获准使用的音色时，提供 5 到 10 秒清晰、单人、干净的 WAV 及逐字转写的 UTF-8 文本。请把自有声样放在仓库外。

```bash
uv run --python 3.12 scripts/speak.py sample.txt --out take-02 \
  --reference ../my-voice.wav --transcript ../my-voice.txt --speed 1
```

若提示缺少 MLX，请确认 `uname -m` 输出为 `arm64`。若提示模型加载失败，请检查可用磁盘空间、内存及权重下载是否完整。此脚本只适用于 Apple Silicon Mac，其他平台仍可使用现成旁白和字幕渲染视频。
