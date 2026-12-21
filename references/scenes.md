# 用字幕编号排镜头

以下示例使用原有拼贴风格。极简手绘共用字幕编号、音频、物件与布局字段。手绘的画幅、重点词、插画和声音设置见 [极简手绘](sketch.md)。

工程包含标题、旁白、SRT 和可选的分镜。路径相对 project.json，所有文件放在同一目录或其子目录内。脚本读取 WAV、MP3、M4A、AAC、FLAC、OGG 或 Opus 音频，按音频实长决定帧数。SRT 使用 UTF-8，不应有重叠、倒序或空字幕。每条建议不超过 15 个汉字。旁白和字幕已变速时不要再加速。

```json
{
  "title": "一张纸的旅行",
  "audio": "voice.wav",
  "captions": "captions.srt",
  "scenes": [
    {
      "from": 1, "to": 1, "layout": "cover", "theme": "blue",
      "heading": "一张纸的旅行", "tag": "纸上故事",
      "object": "plane", "second": "books"
    },
    {
      "from": 2, "to": 2, "layout": "end", "theme": "gold",
      "heading": "翻过这一页\n故事开始了", "object": "typewriter"
    }
  ]
}
```

from 和 to 按字幕的出现顺序从 1 起算，包含两端。镜头按序连续覆盖全部字幕，中间的静音留给前一镜。省略整个 scenes 字段可自动编排。自动版根据字幕时长分组、按关键词选图，短稿可能只有一个镜头。

| layout | 怎么用 |
|---|---|
| cover | 标题和大物件，标题用 `\n` 断成 1～3 行。可加 second、stamp |
| hero | 用 object 做中心动作，second 补充环境，sub 补充一行短说明。两行大标题时省略 sub |
| duel | object 和 second 左右对照，left 和 right 为两边标签。填写 sub 时中间出现因果箭头，否则显示交叉符号。使用 stamp 时左边打勾、右边盖章 |
| document | heading 一行，rows 为最多 4 行短文字组成的数组，末行高亮。可加 stamp |
| quote | tag 标明说话者，heading 放原话或译文，source 写出处，sub 可做单行翻译。最多两行引语 |
| end | 结尾判断，heading 用 `\n` 断为两行，第二行落在纸条上 |

通用字段有 theme（blue、gold、cream、ink、red）、tag（左上角的短标签）、heading、source、object。heading 默认取首镜标题或该段首条字幕。stamp 适用于 cover、hero、duel、document。hit 控制落章相对本镜开头的秒数，默认 0.55，确保落章后能留出至少半秒读字。

## 物件

| 文件 | 内置名称（按从左到右、从上到下） |
|---|---|
| desk | computer、typewriter、clock、server、chip、plane、lamp、megaphone、books |
| world | phone、camera、globe、microscope、train、rocket、scales、folder、coins |
| rules | lock、gate、key、news、stamp、barrier、safe、fan、cluster |

也能将 object 或 second 写成 `art/ticket.png`。支持本地 PNG、WebP、JPEG。透明底、留少量白边、主体居中的方形素材效果较好。先核对素材是否包含人像、商标、水印或敏感信息。

## 验收

```bash
ffprobe -v error -show_entries stream=codec_name,width,height,avg_frame_rate,duration -of json work/final01/video.mp4
ffmpeg -v error -i work/final01/video.mp4 -f null -
ffmpeg -v error -i work/final01/video.mp4 -vf "fps=1/3,scale=180:320,tile=5x5" -frames:v 1 work/check01.jpg
```

最后一条命令预览前 75 秒。另查片尾、盖章一帧和英文最长的一行。修改时保留旧版，换一个空目录再次渲染。
