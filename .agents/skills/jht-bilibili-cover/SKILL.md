---
name: jht-bilibili-cover
description: 生成日本史年表日语朗读的 B 站 JPG 封面。用于延续米白与淡绿分栏、左侧日文标题与假名、右侧 assets 原书线稿的系列版式。
---

从 `texts/*.json` 的 `title`、`furigana_title` 和 `image` 读取标题、读音和原插画文件名。海报左侧放系列名称、假名、明朝体标题和一行简体中文看点。右侧按比例放 `assets/` 对应的插画，用原图线条和淡绿底。必要时裁掉扫描边缘杂点，保留人物和有意义的图中文字。关键元素放进 16:9 图的居中 4:3 安全区。

准备 Python 3、Pillow 和 Fontconfig。在仓库根目录运行 `python3 .agents/skills/jht-bilibili-cover/scripts/render.py texts/篇目.json videos/篇目-B站封面.jpg --hook '简短的中文看点' --preview videos/篇目-B站封面-4比3.jpg`。需安装可用的日文衬线和中文字体。默认采用 JSON 对应的插画，`--art` 可覆盖路径，`--art-crop L T R B` 可收掉原图边缘，`--kana` 可提供核对过的标题读音。

同时查看 1920×1080 JPG 和 1440×1080 居中裁切。核对字形、标题与假名、图中文字及两侧边距。交付主图和 4:3 预览供用户挑选。
