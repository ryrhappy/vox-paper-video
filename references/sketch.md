# 极简手绘

米白纸底，正文用常规黑体，大字用宋体，重点词用陶土橙。画面由文字、插画和细线组成。让一个物件从上句走到下句，避免人物、密集贴纸和连续跳切。这个预设不加背景音乐或音效。已有音轨里的内容会原样保留，需要干声时请提供纯旁白。

## 直接试片

```bash
npm run demo:sketch
npm run demo:sketch:wide
```

[纸飞机示例](../sample/sketch/project.json)使用相同的声音和字幕。竖屏 1080×1920 上文下图，横屏 1920×1080 左文右图，均为每秒 30 帧。两条示例命令加了 `--draft`，宽高均减半。

## 应用到新稿

```bash
node scripts/video.cjs script.txt --out output/ink-new --style sketch --title "指定标题" --voice r7 --speed 1
node scripts/video.cjs output/ink-new/source/project.json --out output/ink-wide --landscape
```

第一条先配音并自动分镜，第二条复用旁白和时间轴渲染横版。已有 project.json 时可以直接指定 `--style sketch` 或在工程顶层写 `"style": "sketch"`。方向由顶层 `orientation` 控制，默认 `portrait`，横屏为 `landscape`。命令行优先，读取已有工程时不写回。

## 逐镜安排

沿用[字幕编号和物件名](scenes.md)。每镜尽量只讲一件事。例句是“从书桌到窗台，可能就三米。”，对应第 2 条字幕。

```json
{
  "from": 2, "to": 2,
  "layout": "hero",
  "tag": "距离",
  "en": "FROM DESK TO WINDOW",
  "heading": "可能就三米。",
  "focus": "三米",
  "object": "plane",
  "setting": "window"
}
```

- **标题与口播**。单条字幕的末尾与 heading 完全一致时，前半句先出现，随后放大后半句。完整标题与首句相同时直接用标题承担字幕。其他口播显示在正文区域，另存完整 SRT。不要再叠一遍底部字幕。
- **重点**。focus 须是 heading 里的连续文字，最好两到六个字。用 `\n` 控制断行，让重点词留在一行内。tag 是简短中文章名，en 是可选的英文小字，不需要时直接省略。source 可放原文出处。
- **插画**。setting 缺省为 plain。使用内置名称时绘制对应的手绘物件，支持自备本地图片。普通构图中 duel 将两件物品左右并置，document 逐行展开 rows。其余构图聚焦主体，可辅以 second。theme 不改变手绘版的暖米色纸底。
- **连续动作**。另有四个场景用同一件 object 做动作。sky 掠过山丘，window 移向月色下的窗台，book 收进书页，open 翻书时重新出现。这四个场景会接管插画区域。需要列表、两物对照或自定义第二物件时用 plain。
- **节奏**。依据旁白停顿切镜。为重点词和插画动作留出读完的时间。先看预览，必要时缩短标题、把长句分成两条字幕或调整断行。音乐由使用者后期添加。
