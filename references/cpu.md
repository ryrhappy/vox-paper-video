# 用 CPU 给新稿配音

没有专用显卡也可以在本机运行 [ZipVoice](https://github.com/k2-fsa/ZipVoice)。脚本使用 [sherpa-onnx 的 Python 3.12 预编译包](https://pypi.org/project/sherpa-onnx/2.0.4/#files)，适用于有对应依赖包的 Windows、Linux 和 macOS 环境。已在 Apple Silicon Mac 的 CPU 上试跑。不同模型对同一声样的音色和停顿还原会有差异，Apple Silicon 用户也可以试听 [Qwen3-TTS 方案](voice.md)。

1. 安装 [uv](https://docs.astral.sh/uv/) 和 FFmpeg，将 `ffmpeg` 加到 PATH，或把环境变量 `FFMPEG_PATH` 设为它的完整可执行文件路径。
2. 在仓库根目录准备 `narration.txt`，存为 UTF-8 纯文本，每行一句。只放要念的台词。先试两句，检查数字和专名读音。遇到金额、编号或长数字，直接写成需要听到的中文读法。
3. 从仓库根目录运行以下命令，选择新建或空输出目录。

```bash
uv run --python 3.12 scripts/speak_cpu.py narration.txt --out take-cpu --title "折一架纸飞机" --voice r7 --speed 1.2
```

生成 `take-cpu/voice.wav`、`captions.srt` 和渲染器读取的 `project.json`。输出为 24 kHz 单声道。脚本根据每句音频实长生成字幕，句内切点按文字长度和低音量时段估计。请试听并检查字幕。默认速度 1.2，范围 0.5 到 2。导入渲染器后无需再次加速。

`r7` 和 `r8` 为同一位授权者的两种参考片段。试试 `--voice r8` 对比连读。也可用 `--reference ../voice.wav --transcript ../voice.txt` 替换 `--voice r7`，提供自己有权使用的 5 至 10 秒单人录音及对应逐字文本。合成语音不代表原说话人实际说过这些话。

## 模型下载与离线使用

首次启动时，uv 会安装 Python 依赖，脚本会另从 GitHub 下载约 170 MB 模型和词典。声样和稿件只在本机处理。脚本在用户主目录 `.cache/vox-paper-video/zipvoice-v1` 缓存并校验 SHA-256。再次运行时可复用。若下载中断，可重试或手动把以下三个原始文件放进独立、可写、路径不含英文逗号的目录，例如 `models-zipvoice`。

- [sherpa-onnx-zipvoice-distill-int8-zh-en-emilia.tar.bz2](https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/sherpa-onnx-zipvoice-distill-int8-zh-en-emilia.tar.bz2)
- [vocos_24khz.onnx](https://github.com/k2-fsa/sherpa-onnx/releases/download/vocoder-models/vocos_24khz.onnx)
- [lexicon-en-us.txt](https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/lexicon-en-us.txt)

不必手动解包。指定 `--model` 后，脚本只从该目录读取模型或解压经校验的文件。Python 和依赖已缓存时，可同时让 uv 离线运行。

```bash
uv run --offline --python 3.12 scripts/speak_cpu.py narration.txt --out take-offline --model models-zipvoice
```
