# 纸上解说 · Vox Paper Video

把中文文章做成无人物解说视频。内置两种画风、27 种物件、6 种镜头构图和同一位讲述者授权的 2 段真人声样。

- **极简手绘**。暖米色纸、宋体、陶土橙划线与手绘小动画，支持横竖屏，只留旁白。
- **纸质拼贴**。高对比色、纸片物件、印章和撕纸转场。默认竖屏，在本地生成背景音乐和音效。

[看手绘动画《一架纸飞机，能飞多远？》](https://github.com/ryrhappy/vox-paper-video/raw/refs/heads/main/sample/sketch/preview.mp4) · [看纸拼贴示例](https://github.com/ryrhappy/vox-paper-video/raw/refs/heads/main/sample/preview.mp4) · [示例分镜](sample/project.json) · [打包下载](https://github.com/ryrhappy/vox-paper-video/archive/refs/heads/main.zip)

<img src="sample/sketch/cover.jpg" width="225" alt="极简手绘，纸飞机掠过群山"> <img src="sample/cover.jpg" width="225" alt="示例封面，一架纸飞机和几本书">

## 先试一条成片

安装 [Node.js](https://nodejs.org/) 20 或更高版本。下载 ZIP 解压后在项目目录运行最后两行，或者用 Git 克隆。

```bash
git clone https://github.com/ryrhappy/vox-paper-video.git
cd vox-paper-video
npm ci
npm run demo
```

打开 `output/demo/video.mp4`。这个示例带现成旁白，不用下载语音模型或申请 API 密钥。目录内还有封面和字幕。为保留不同版本，已写入的目录不会覆盖。再次渲染可用 `node scripts/video.cjs sample/project.json --out output/demo-02 --draft`。

## 试试极简手绘

```bash
npm run demo:sketch
npm run demo:sketch:wide
```

两条命令使用相同的[示例分镜](sample/sketch/project.json)和旁白，无需语音模型。第一条在 `output/sketch` 生成上文下图的竖屏预览，第二条在 `output/sketch-wide` 生成左文右图的横屏预览。天空、夜窗、夹书和翻页随叙述切换。输出没有新增配乐或音效。

把已有工程换成手绘风格可执行 `node scripts/video.cjs sample/project.json --style sketch --out output/ink-01`。加 `--landscape` 导出 1920×1080 横屏。详见 [手绘参数与分镜](references/sketch.md)。

## 换成自己的稿子

额外安装 [uv](https://docs.astral.sh/uv/)。把要念的文字放进 UTF-8 的 `script.txt`，一行一句。建议先用两句试音。以下命令使用内置女声，生成全尺寸视频。

```bash
node scripts/video.cjs script.txt --out output/my-01 --title "我的视频标题" --voice r7 --speed 1.2
```

- 首次合成会下载本地模型。Apple 芯片 Mac 默认使用 [Qwen3-TTS](references/voice.md)，约 2.3 GB。其他平台默认走 [CPU 方案](references/cpu.md)，模型和词典合计约 170 MB。也能手动加 `--engine cpu`。依赖由 uv 安装。两种模型生成的音色会略有不同。
- `--voice r8` 换连读声样。要用自己的声样，按上方对应的配音说明提供 WAV 和逐字转写。人声推理在本机运行。
- 加 `--style sketch` 用手绘风格。默认输出 1080×1920、30 帧每秒、H.264 和 AAC。加 `--draft` 可以快速生成 540×960 的预览。加 `--silent-score` 保留干声。
- 命令优先使用系统 FFmpeg，然后尝试 npm 安装的二进制，也可以设置环境变量 `FFMPEG_PATH`。在 Mac 上实测过两套合成流程，其他系统还取决于对应平台的二进制依赖。
- 自动分镜用字幕时长和关键词选图。想控制讲述节奏、改标题或换图，可编辑 `output/my-01/source/project.json`，再用下一节的命令渲染，无需重做旁白。

## 用已有的 WAV 和 SRT

把语音与字幕放到同一目录，按 [分镜参数](references/scenes.md) 写一份 project.json。也可以从 [示例](sample/) 复制一个工程后修改。

```bash
node scripts/video.cjs output/my-01/source/project.json --out output/my-02
```

需要逐镜设计时，可用引语、文件展开、左右对照、中心物件、标题或收尾镜头。支持本地透明 PNG。检查人名、数字读音和字幕，逐句复听后再发布。

## 在 Codex 里用

把整个项目放到 `~/.codex/skills/vox-paper-video`，确认目录内能直接看到 [SKILL.md](SKILL.md)，并在该目录执行一次 `npm ci`。开启新会话，给出正文或有权读取的文档链接。

> 用 $vox-paper-video 做一条竖屏极简手绘解说。米白纸底、宋体、橙色划线，不画人物。用 r7 女声，只留旁白，我自己加音乐。保留给定标题，逐镜设计并导出成片、封面和字幕。

## 素材与使用范围

代码、分镜、手绘物件和随附纸片插图可下载、修改并用于制作视频。内置声样的提供者已同意公开两段录音，允许下载者用该音色合成新台词及制作视频。新台词由使用者负责，请勿冒称本人实录、冒充说话者或暗示本人背书。请只使用获授权的第三方声音和素材。

内附字体为 [Noto Sans CJK SC Black 与 Regular](https://github.com/notofonts/noto-cjk/tree/main/Sans/OTF/SimplifiedChinese) 和 [Noto Serif CJK SC Regular](https://github.com/notofonts/noto-cjk/tree/main/Serif/OTF/SimplifiedChinese)，见 [SIL Open Font License](assets/OFL.txt)。模型权重按需单独下载，相关条款见对应项目。此项目独立制作，与 Vox Media 无隶属关系。
