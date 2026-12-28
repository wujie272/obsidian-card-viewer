![Plugin Screenshot](./screenshot.png)

[![README](https://img.shields.io/badge/README-中文-brightgreen.svg)](./README-zh.md)

Display card views for movies, TV shows, books, and music, with covers and metadata.

- 🎨 Beautiful card display interface
- 🎬 Support for four card types: movies, TV shows, books, and music  
- 🖼️ Image code blocks preview in grid layout with lightbox support in reading mode
- 🌐 Optional HTML code block rendering

## Usage

### Templater Plugin Usage Example

https://github.com/user-attachments/assets/fab12904-d1db-41c2-83bf-fd26013910f1


### Card Formats

##### Movie Card

````
```card-movie
id: 1356587
title: Chang'an Lychee
release_date: 2025-07-12
region: China
rating: 7.5
runtime: 122 minutes
genres: Drama, History, Comedy
overview: During the Tang Tianbao period, middle-aged Li Shande (Dapeng) grumbled through many jobs, spent a lot of money frugally, but still remained a nameless clerk. However, everything seemed to turn around with a summons. One day, someone arranged for him a lucrative position as "Lychee Envoy". If successful, it would mean wealth and a life reversal, but if he failed...
poster: attachment/media/movie-1356587-1754901879016.jpg
```
````

##### TV Show Card

````
```card-tv
id: 1396-Breaking Bad
title: Breaking Bad
release_date: 2008-01-20
region: United States of America
rating: 8.925
genres: Drama, Crime
overview: High school chemistry teacher Walter H. White is the sole breadwinner for his struggling family. Having lived most of his life law-abiding and diligent, he suddenly learns on his 50th birthday that he has terminal lung cancer, making his already difficult life even worse. To ensure his pregnant wife Skyler and disabled son Walter Jr. can live comfortably after his death, Walter decides to take desperate measures.
poster: attachment/media/tv-1396-1754901495923.jpg
```
````

##### Book Card

````
```card-book
id: 37359280
title: Artificial Girl
release_date: 2025-07
region: Malaysia
rating: 7.7
genres: Science Fiction, Fantasy
overview: "Artificial Girl" is the first novel by Malaysian Chinese writer Gong Wanhui. It tells the story of a near future where the world is destroyed by a plague. A weary father travels with his artificial daughter Lilika through city ruins reclaimed by jungle, passing through doors of memory to shuttle back to the past and experience buried memories.
poster: attachment/media/book-37359280-1754902931565.jpg
author: Gong Wanhui
publisher: Zhejiang Literature and Art Publishing House
isbn: 9787533980054
external_url: https://book.douban.com/subject/37359280/
```
````

##### Music Card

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

> **Note**: The `duration` field for music is in seconds and will be automatically converted to "minutes:seconds" format when displayed (e.g., 4:30).

##### Project Card

````
```card-project
title: MC Mod Wiki Helper
icon: 🧱
repo: wujie272/obsidian-mcmod-wiki
version: 1.6.4
author: Jay
license: MIT
platform: Desktop + Mobile
minAppVersion: 1.4.0
updated: 2026-12
overview: Search MC百科 / Modrinth / CurseForge and turn an entry into a structured note.
sources: MC百科, Modrinth, CurseForge
tags: minecraft, mcmod, modrinth
features: Generate note: title / category / versions / cover / body | Refresh in place: keep your own content untouched
install: BRAT → Add Beta plugin → wujie272/obsidian-mcmod-wiki
```
````

##### Mod Card

Meant to be used together with the [mcmod-wiki](https://github.com/wujie272/obsidian-mcmod-wiki) plugin. The short way is to point at a generated note and let it fill the fields from the note frontmatter:

````
```card-mod
note: Minecraft/mods/create.md
downloads: 120M
versions: 1.20.1, 1.19.2
```
````

Or write everything by hand:

````
```card-mod
title: Create
title_en: Create
source: mcmod
id: 2021
platform: Client / Server
loader: Forge / Fabric
env: Client, Server
status: Active
open_source: Open source
categories: Tech, Logistics
versions: 1.20.1, 1.19.2
author: simibubi
downloads: 120M
license: MIT
tags: automation, gears
updated: 2026-12
overview: A mechanical automation mod built around gears and stress.
```
````

##### HTML Content Preview

````
```html
<div style="padding: 20px; background: linear-gradient(45deg, #ff6b6b, #4ecdc4); border-radius: 10px; color: white; text-align: center;">
  <h2>Hello World!</h2>
  <p>This is an HTML content example</p>
  <button onclick="alert('Hello!')" style="padding: 8px 16px; border: none; border-radius: 5px; background: white; color: #333; cursor: pointer;">Click Me</button>
</div>
```
````

> **Note**: `HTML` content preview is enabled by default. You can disable it in plugin settings.

https://github.com/user-attachments/assets/b0057692-e6a8-45b2-b3e4-3d030ce709dd





#### Card interactions

- **Clamped overview**: the overview shows 3 lines; the 「展开全文 / 收起」button only appears when it actually overflows. The text always stays selectable.
- **Selecting text cancels navigation**: clicking the card while text is selected does nothing — clear the selection first.
- **Click the cover for a lightbox**: clicking a poster or a mod cover opens a large image overlay (click outside or press Esc to close) instead of following the link; other areas of the card still navigate.
- External links are always opened with `window.open(url, "_blank", "noopener")`.

#### Working with the settings panel

- **Type tabs**: six pill buttons at the top; only the selected card type is rendered. The `-N` badge is how many fields are hidden for that type.
- **Search**: type 作者 / 下载量 etc. to filter fields across all six types.
- **✎ rename**: the pencil on the right of a field row reveals the label input (collapsed by default to save space).
- **Collapsible blocks**: 自定义字段 / 批量操作 are `<details>` elements; their open state is remembered.
- Toggles, renames and custom fields **re-render the open notes immediately** — no plugin restart needed — and the scroll position is kept.

#### Rename fields / add custom fields

Every built-in field row has a text box on the right; whatever you type becomes its label (leave it empty to fall back to the default, e.g. 主演 → 演员表).

Each card type also has a **自定义字段 / Custom fields** list: hit **添加自定义字段**, put the field name on the left and its label on the right.
- The field name can be written in the code block (`观影渠道: IMAX`); keys the card does not know are kept verbatim.
- With `note:` you can skip the code block and let it read the same key from the note frontmatter (`binding: 平装` → 装帧).
- Fields you never register in the settings are not rendered, so spare keys in a code block are harmless.

## Field Descriptions

### Common Fields

- `title`: Title (required)
- `id`: Identifier (can be number or string)
- `release_date`: Release date (displayed in detailed information)
- `region`: Region
- `rating`: Rating (automatically displayed as one decimal place, e.g., 8.0)
- `genres`: Type/Genre
- `overview`: Synopsis
- `poster`: Poster/cover image path

### Local Image Path Prefix

If card data uses paths relative to an exported content root, configure **Local image path prefix** in the plugin settings. For example, setting the prefix to `site` makes `attachments/cover.jpg` fall back to `site/attachments/cover.jpg` when existing Obsidian resolution and the original path lookup both fail.

The prefix is only used as a final fallback, and the setting is empty by default, so existing vaults keep their current behavior.

### Field visibility settings

In the plugin settings, the **Card field visibility** section lets you pick which fields are shown for each card type (movie / TV / book / music). Unchecked fields are not rendered at all (no empty row, no leftover gap). Click the **Restart plugin** button at the bottom of the settings tab (or reopen the note) to apply the change. When the setting is missing from an older `data.json`, every field stays visible.

> **`note:` also reads the note body**: mcmod-wiki writes the cover as `![cover](...)` in the body and keeps 作者 / 分类 / 运行环境 in the 「基本信息」 table plus versions in the 「支持版本」 table — all of those are read too (frontmatter wins; the table's 分类 overrides the less specific 类型).

> **`note:` works for every card type**: write `note: some-note.md` and the card fills missing fields from that note's frontmatter (douban plugin's `doubanId` / `score` / `cover` / `genre` / `datePublished` / `country` / `director` / `actor` / `time` / `desc` / `url`, and mcmod-wiki's `来源` / `mcmod` / `modrinth` / `平台` / `运作方式` / `状态` / `标签`). Fields written in the code block take precedence.

> **External covers**: when `poster` / `cover` is an `https://…` URL, the plugin downloads it with `requestUrl` first (douban's `doubanio.com` gets a `Referer: https://book.douban.com/` header, otherwise it answers 418), inlines it as a data URL and only then sets `<img src>`. If the download fails the original URL is kept and the failure placeholder offers an "打开原图" link. Each URL is fetched once per session (in-memory cache).

### Movie-Specific Fields

- `runtime`: Duration (in minutes, can include unit like "122 minutes")
- `director`: Director(s), comma separated
- `actor`: Cast, first 6 are shown, the rest collapse into "等 N 人"
- `title_en`: Original / English title, shown under the title (`originalTitle` in douban notes)

### TV Show-Specific Fields

(No specific fields, use common fields)

### Book-Specific Fields

- `author`: Author
- `publisher`: Publisher
- `isbn`: ISBN number
- `pages`: Page count
- `external_url`: External link (e.g., Douban link)

### Music-Specific Fields

- `author`: Author/Artist
- `album`: Album
- `duration`: Duration (in seconds, displayed as minutes:seconds format)
- `url`: Play link

### HTML Content Description

- Uses standard ```html code block format
- Automatically renders as interactive HTML content in reading mode
- Shows source code in edit mode
- Supports full HTML syntax and CSS styles

## Commands

Two entries are added to the command palette (`Ctrl/Cmd + P`), meant to be used with notes generated by mcmod-wiki:

| Command | What it does |
| --- | --- |
| `从当前笔记生成卡片` (Insert card from current note) | Detects the card type from the note frontmatter (`type: movie / teleplay / book / music`, or a mod note carrying `mcmod` / `modrinth`) and inserts the matching `card-xxx` block with a single `note: <this note's path>` line; the rest comes from the frontmatter |
| `从剪贴板链接生成卡片` (Insert card from clipboard link) | Parses an MC百科 / Modrinth / CurseForge entry link from the clipboard into `source` + `id` + url and inserts the card block. If the clipboard is unreadable or holds no recognizable link, a prompt appears to paste it manually |

Recognized links:

- `mcmod.cn/class/2021.html`, `/item/12345.html`, `/modpack/66.html` → `source: mcmod`
- `modrinth.com/mod/sodium-extra` (also `modpack` / `plugin` / `resourcepack` / `shader` / `datapack`) → `source: modrinth`
- `curseforge.com/minecraft/mc-mods/jei` (also `modpacks` / `texture-packs` / `worlds` / `bukkit-plugins`) → `source: curseforge`

`?query` / `#hash` tails are ignored. Modrinth and CurseForge links get a guessed title from the slug (`sodium-extra` → `Sodium Extra`); mcmod links get no `title` line.

## Card Layout Description

- **Rating Display**: All ratings are displayed with one decimal place (e.g., 8.0, 7.7, 9.3)
- **Music Duration**: Automatically converts from seconds to minutes:seconds format (e.g., 270 seconds → 4:30)
- **Star Rating**: Converts from 10-point scale to 5-star display

## Installation

Open the community plugins market, search for "Card Viewer", click the "Install" button.

### Manual Installation

1. Copy the plugin folder to the `.obsidian/plugins/` directory
2. Enable the "Card Viewer" plugin in Obsidian settings
3. Restart Obsidian

## Notes

- Cards must be written strictly according to the format, otherwise they may not display correctly
- Image paths support both relative and absolute paths
- Ratings should use numbers from 0-10, automatically displayed with one decimal place
- Music duration should be input in seconds, automatically converted to minutes:seconds format when displayed
