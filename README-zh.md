![Plugin Screenshot](./screenshot.png)

[![README](https://img.shields.io/badge/README-EN-brightgreen.svg)](./README.md)

一个用于在 Obsidian 中解析和查看电影、电视剧、书籍、音乐卡片的插件。

- 🎨 美观的卡片显示界面
- 🎬 支持电影、电视剧、书籍、音乐四种卡片类型
- 🖼️ 图片代码块在阅读模式下九宫格预览，支持点击查看大图
- 🌐 HTML 代码块可选择是否进行渲染

## 使用方法

### 使用 Templater 插件示例

https://github.com/user-attachments/assets/fab12904-d1db-41c2-83bf-fd26013910f1


### 卡片格式

##### 电影卡片

````
```card-movie
id: 1356587
title: 长安的荔枝
release_date: 2025-07-12
region: China
rating: 7.5
runtime: 122分钟
genres: 剧情, 历史, 喜剧
overview: 唐天宝年间，人到中年的李善德（大鹏 饰）骂骂咧咧干了很多活，抠抠搜搜花了不少钱，到头来却还是个无名小吏。然而这一切随着一次召见似乎有了转机，某天有人安排给他一个"荔枝使"的肥差，只要办成，那就是荣华富贵人生逆袭，但要是办不成……
poster: attachment/media/movie-1356587-1754901879016.jpg
```
````

##### 电视剧卡片

````
```card-tv
id: 1396-绝命毒师
title: 绝命毒师
release_date: 2008-01-20
region: United States of America
rating: 8.925
genres: 剧情, 犯罪
overview: 新墨西哥州的高中化学老师沃尔特·H·怀特是拮据家庭的唯一经济来源。他大半生安分守己，兢兢业业，却在50岁生日之际突然得知自己罹患肺癌晚期的噩耗，原本便不甚顺意的人生顿时雪上加霜。为了保障怀孕的妻子斯凯勒和残疾的儿子小沃特能在自己死后衣食无忧，沃尔特决意铤而走险。
poster: attachment/media/tv-1396-1754901495923.jpg
```
````

##### 书籍卡片

````
```card-book
id: 37359280
title: 人工少女
release_date: 2025-07
region: 马来西亚
rating: 7.7
genres: 科幻，魔幻
overview: 《人工少女》是马来西亚华人作家龚万辉的首部长篇小说，讲述了在近未来，世界因为一场瘟疫而毁灭，疲惫的父亲带着他的人工女儿莉莉卡，跋涉在被雨林接管的城市废墟之中，通过一扇扇记忆之"门"，穿梭回过去，经历封藏的往事。
poster: attachment/media/book-37359280-1754902931565.jpg
author: 龚万辉
publisher: 浙江文艺出版社
isbn: 9787533980054
external_url: https://book.douban.com/subject/37359280/
```
````

##### 音乐卡片

````
```card-music
id: 2106636228
title: ENOUGH!
author: Eternxlkz
album: ENOUGH!
release_date: 2023-12-14
duration: 90
genres: Pop
poster: attachment/media/music-https___163cn_tv_Ial8GCT-1754901733825.jpg
url: https://163cn.tv/Ial8GCT
```
````

> **注意**：音乐的 `duration` 字段以秒为单位，显示时会自动转换为 "分:秒" 格式（如 4:30）。

##### 项目卡片

````
```card-project
title: MC百科助手
icon: 🧱
repo: wujie272/obsidian-mcmod-wiki
version: 1.6.4
author: Jay
license: MIT
platform: 桌面 + 移动
minAppVersion: 1.4.0
updated: 2026-12
overview: 把 MC百科 / Modrinth / CurseForge 塞进 Obsidian：搜条目、插链接、一键抓成结构化笔记。
sources: MC百科, Modrinth, CurseForge
tags: minecraft, mcmod, modrinth
features: 生成条目笔记：标题 / 分类 / 版本 / 封面 / 正文一次抓齐 | 原地刷新：只更新 frontmatter 和表格，正文不动
install: BRAT → Add Beta plugin → wujie272/obsidian-mcmod-wiki
```
````

##### 模组卡片

配合 [mcmod-wiki](https://github.com/wujie272/obsidian-mcmod-wiki) 插件使用，用来展示一个模组 / 资料条目的信息。最省事的写法是直接指向已生成的笔记，让它从 frontmatter 补字段：

````
```card-mod
note: 我的世界/模组/机械动力.md
downloads: 1.2亿
versions: 1.20.1, 1.19.2
```
````

也可以全部手写：

````
```card-mod
title: 机械动力
title_en: Create
source: mcmod
id: 2021
platform: 客户端 / 服务端
loader: Forge / Fabric
env: 客户端, 服务端
status: 活跃
open_source: 开源
categories: 科技, 物流
versions: 1.20.1, 1.19.2
author: simibubi
downloads: 1.2亿
license: MIT
tags: 自动化, 齿轮
updated: 2026-12
overview: 一套以齿轮与应力为核心的机械自动化模组。
```
````

##### HTML 内容预览

````
```html
<div style="padding: 20px; background: linear-gradient(45deg, #ff6b6b, #4ecdc4); border-radius: 10px; color: white; text-align: center;">
  <h2>Hello World!</h2>
  <p>这是一个 HTML 内容示例</p>
  <button onclick="alert('Hello!')" style="padding: 8px 16px; border: none; border-radius: 5px; background: white; color: #333; cursor: pointer;">点击我</button>
</div>
```
````

> **Note**: 可以在插件设置中关闭 `HTML` 内容预览功能。

https://github.com/user-attachments/assets/b0057692-e6a8-45b2-b3e4-3d030ce709dd

## 字段说明

### 通用字段

- `title`: 标题（必填）
- `id`: 标识符（可为数字或字符串）
- `release_date`: 发布日期（显示在详细信息中）
- `region`: 地区
- `rating`: 评分（自动显示为一位小数，如 8.0）
- `genres`: 类型/流派
- `overview`: 简介
- `poster`: 海报/封面图片路径

### 本地图片路径前缀

如果卡片数据使用的是相对于导出内容根目录的路径，可以在插件设置中填写“本地图片路径前缀”。例如填写 `site` 后，当 Obsidian 无法解析 `attachments/cover.jpg` 且原路径不存在时，插件会继续尝试 `site/attachments/cover.jpg`。

前缀路径只作为最终兜底，并且该配置默认留空，因此不会改变现有 Vault 的行为。

### 字段显示设置

插件设置页面的「卡片字段显示」可以为每种卡片类型（电影 / 剧集 / 书籍 / 音乐）分别勾选要显示的字段，取消勾选的字段不会被渲染（不占行、不留空白）。改动后点击设置页底部的「重启插件」按钮（或重新打开笔记）即可生效。旧版本保存的配置里没有这一项时，所有字段默认显示。

> **`note:` 还会读正文**：mcmod-wiki 把封面写在正文 `![cover](...)`、作者/分类/运行环境写在「基本信息」表、「支持版本」表里，这些也会被读出来补进卡片（frontmatter 里有的字段优先；`分类` 表比 frontmatter 的 `类型` 更具体，会覆盖它）。

> **`note:` 是通用字段**：任何卡片类型都可以写 `note: 某篇笔记.md`，卡片会去读那篇笔记的 frontmatter 补字段（豆瓣插件的 `doubanId` / `score` / `cover` / `genre` / `datePublished` / `country` / `director` / `actor` / `time` / `desc` / `url`，以及 mcmod-wiki 的 `来源` / `mcmod` / `modrinth` / `平台` / `运作方式` / `状态` / `标签`）。代码块里显式写的字段优先。

> **外链封面**：`poster` / `cover` 写 `https://…` 时，插件会用 `requestUrl` 先把图抓下来（豆瓣图床 `doubanio.com` 会自动带上 `Referer: https://book.douban.com/`，否则返回 418），转成 data URL 再塞给 `<img>`，抓不到就保留原链接并在失败占位里给一个「打开原图」。同一个 URL 只抓一次（插件内有缓存）。

### 电影特有字段

- `runtime`: 时长（分钟，也可带单位如"122分钟"）
- `director`: 导演（多个用逗号分隔）
- `actor`: 主演，最多显示前 6 位，多了显示「等 N 人」
- `title_en`: 原名 / 英文名，显示在标题下方（笔记里通常叫 `originalTitle`）

### 电视剧特有字段

（无特有字段，使用通用字段即可）

### 书籍特有字段

- `author`: 作者
- `publisher`: 出版社
- `isbn`: ISBN号码
- `pages`: 页数
- `external_url`: 外部链接（如豆瓣链接）

### 音乐特有字段

- `author`: 作者/歌手
- `album`: 专辑
- `duration`: 时长（秒，显示为分:秒格式）
- `url`: 播放链接

### 模组卡片字段（`card-mod`）

- `source`: `mcmod` / `modrinth` / `curseforge`，决定高亮胶囊和链接前缀
- `id`: 条目 ID / slug（`mcmod` 会拼成 `mcmod.cn/class/<id>.html`）
- `title_en`: 英文名 / 别名
- `platform` / `loader` / `env` / `status`: 平台、加载器（`/` `、` 可并排多个）、运行环境、状态，均为胶囊
- `versions`: 支持的 MC 版本，逗号 / 空格 / `、` / `/` 分隔，渲染成版本小标签
- `open_source` / `categories` / `downloads` / `license` / `tags` / `author` / `updated`: 信息网格里的行
- `overview`: 简介
- `cover`（同 `poster`）: 封面图路径，缺省用标题首字占位
- `note`: 指向 mcmod-wiki 生成的笔记，从它的 frontmatter（`title` / `aliases` / `来源` / `mcmod` / `modrinth` / `平台` / `运作方式` / `状态` / `类型` / `标签`）自动补字段；**代码块里显式写的字段优先**

### 项目卡片（`card-project`）

用于展示开源项目 / 自己写的插件的卡片，代码块用 ```card-project。

- `repo`: GitHub 仓库 `owner/name`；用于拼主链接和 Releases 链接，点卡片默认跳 GitHub
- `version` / `license` / `author` / `updated`: 副标题与右上角徽章、底部更新时间
- `icon`: emoji，或图片路径（按本地图片规则解析，加载失败回退标题首字）
- `overview`: 一句话简介
- `sources`: 数据源 / 亮点，逗号或 `|` 分隔，显示为高亮胶囊
- `tags`: 普通标签，逗号或 `|` 分隔
- `features`: 功能列表，`|` 分隔；`标题：说明` 的冒号前部分会加粗
- `platform` / `minAppVersion`: 平台与最低 Obsidian 版本，显示为胶囊
- `install`: 安装说明，一行等宽文本（长按可全选复制）

````
```card-project
title: MC百科助手
icon: 🧱
repo: wujie272/obsidian-mcmod-wiki
version: 1.6.4
author: Jay
license: MIT
platform: 桌面 + 移动
minAppVersion: 1.4.0
updated: 2026-12
overview: 把 MC百科 / Modrinth / CurseForge 塞进 Obsidian：搜条目、插链接、一键抓成结构化笔记。
sources: MC百科, Modrinth, CurseForge
tags: minecraft, mcmod, modrinth
features: 生成条目笔记：标题 / 分类 / 版本 / 封面 / 正文一次抓齐 | 原地刷新：只更新 frontmatter 和表格，正文不动
install: BRAT → Add Beta plugin → wujie272/obsidian-mcmod-wiki
```
````

字段显示可在设置里逐项开关（见上方「字段显示设置」）。

### HTML 内容说明

- 使用标准的 ```html 代码块格式
- 在阅读模式下自动渲染为可交互的 HTML 内容
- 在编辑模式下显示源代码
- 支持完整的 HTML 语法和 CSS 样式

## 命令

命令面板（`Ctrl/Cmd + P`）里新增了两个命令，配合 mcmod-wiki 的笔记用：

| 命令 | 作用 |
| --- | --- |
| `从当前笔记生成卡片` | 根据当前笔记的 frontmatter 自动判断卡片类型（`type: movie / teleplay / book / music`，或带 `mcmod` / `modrinth` 的模组笔记），在光标处插入对应的 `card-xxx` 块，里面只有一行 `note: <本笔记路径>`，其余字段由 frontmatter 自动补 |
| `从剪贴板链接生成卡片` | 读取剪贴板里的 MC百科 / Modrinth / CurseForge 条目链接，解析出 `source` + `id` + 链接并插入卡片块；剪贴板读不到或不是可识别的链接时，会弹一个输入框让你手动粘贴 |

链接识别规则：

- `mcmod.cn/class/2021.html`、`/item/12345.html`、`/modpack/66.html` → `source: mcmod`
- `modrinth.com/mod/sodium-extra`（也支持 `modpack` / `plugin` / `resourcepack` / `shader` / `datapack`）→ `source: modrinth`
- `curseforge.com/minecraft/mc-mods/jei`（也支持 `modpacks` / `texture-packs` / `worlds` / `bukkit-plugins`）→ `source: curseforge`

链接后面的 `?query` / `#hash` 会被忽略；modrinth 和 curseforge 会按 slug 猜一个标题（`sodium-extra` → `Sodium Extra`），mcmod 猜不出来就不写 `title` 行。

## 卡片布局说明

- **评分显示**：所有评分都显示为一位小数（如 8.0、7.7、9.3）
- **音乐时长**：自动从秒转换为分:秒格式（如 270秒 → 4:30）
- **星星评分**：基于10分制转换为5星制显示

## 安装

打开社区插件市场，搜索 "Card Viewer"，点击 "安装" 按钮。

### 手动安装

1. 将插件文件夹复制到 `.obsidian/plugins/` 目录下
2. 在 Obsidian 设置中启用 "Card Viewer" 插件
3. 重启 Obsidian

## 注意事项

- 卡片必须严格按照格式书写，否则可能无法正常显示
- 图片路径支持相对路径和绝对路径
- 评分建议使用 0-10 的数字，显示时自动保留一位小数
- 音乐时长以秒为单位输入，显示时自动转换为分:秒格式
