import assert from "node:assert/strict";
import test from "node:test";
import { build } from "esbuild";

const buildResult = await build({
  entryPoints: ["src/renderers/cardRenderer.ts"],
  bundle: true,
  format: "esm",
  platform: "node",
  write: false,
  plugins: [
    {
      name: "obsidian-mock",
      setup(builder) {
        builder.onResolve({ filter: /^obsidian$/ }, () => ({
          path: "obsidian",
          namespace: "obsidian-mock",
        }));
        builder.onLoad({ filter: /.*/, namespace: "obsidian-mock" }, () => ({
          loader: "js",
          contents: `
            export function setIcon() {}
            export const Keymap = { isModEvent: () => false };
            export class TFile {
              static [Symbol.hasInstance](value) { return value?.isTFile === true; }
            }
            export function normalizePath(path) {
              return path.replace(/\\\\/g, "/").replace(/\\/+/g, "/").replace(/\\/$/, "");
            }
            export function requestUrl() {
              return Promise.resolve({ status: 404, headers: {}, arrayBuffer: new ArrayBuffer(0) });
            }
          `,
        }));
      },
    },
  ],
});

const moduleUrl = `data:text/javascript;base64,${Buffer.from(
  buildResult.outputFiles[0].text
).toString("base64")}`;
const { CardRendererImpl } = await import(moduleUrl);

class FakeEl {
  constructor(tagName) {
    this.tagName = tagName;
    this.children = [];
    this.classes = [];
    this.text = "";
    this.attrs = {};
    this.style = {};
  }
  createEl(tagName, opts = {}) {
    const el = new FakeEl(tagName);
    if (opts.cls) el.classes = String(opts.cls).split(/\s+/).filter(Boolean);
    if (opts.text) el.text = String(opts.text);
    if (opts.attr) el.attrs = opts.attr;
    this.children.push(el);
    return el;
  }
  createSpan(opts = {}) {
    return this.createEl("span", opts);
  }
  addClass(cls) {
    this.classes.push(cls);
  }
  removeClass(cls) {
    this.classes = this.classes.filter((c) => c !== cls);
  }
  setText(value) {
    this.text = String(value);
    return this;
  }
  addEventListener() {}
  querySelector(selector) {
    const cls = selector.replace(/^\./, "");
    for (const child of this.children) {
      if (child.classes.includes(cls)) return child;
      const found = child.querySelector(selector);
      if (found) return found;
    }
    return null;
  }
  queryAll(cls) {
    const hits = [];
    for (const child of this.children) {
      if (child.classes.includes(cls)) hits.push(child);
      hits.push(...child.queryAll(cls));
    }
    return hits;
  }
  textContent() {
    return [this.text, ...this.children.map((c) => c.textContent())]
      .filter(Boolean)
      .join(" | ");
  }
}

const NOTE = "Resources/game/Minecraft/丰富的生态 (Ecologics).md";
const COVER = "https://i.mcmod.cn/class/cover/20220421/1650524696_2_nPGt.jpg";

const frontmatter = {
  title: "丰富的生态",
  来源: "MC百科",
  aliases: ["Ecologics"],
  mcmod: "https://www.mcmod.cn/class/6198.html",
  类型: "模组",
  平台: "JAVA版 (JAVA Edition)",
  运作方式: "Forge, Fabric, NeoForge",
  状态: "活跃",
  标签: ["生态", "生物群系"],
};

const content = `---

\`\`\`card-mod
note: ${NOTE}
\`\`\`

# 丰富的生态 · Ecologics

![cover](${COVER})

## 基本信息

| 项目 | 内容 |
| --- | --- |
| 类型 | 模组 |
| 分类 | 装饰Mod、资源、结构、生物、食物、模型、建材 |
| 支持平台 | JAVA版 (JAVA Edition) |
| 运作方式 | Forge, Fabric, NeoForge |
| 运行环境 | 客户端需装, 服务端需装 |
| 标签 | 生态、生物群系 |
| 作者 | SameButDifferent（所有者）、Avila27（美术）、crispytwig（美术）、irishjevil（美术）、Drigonis（美术） |
| 状态 | 活跃 / 开源 |

## 支持版本

| 加载器 | MC 版本 |
| --- | --- |
| Fabric | 26.x、1.21.x、1.19.x、1.18.x、1.20.1 |
| NeoForge | 26.x、1.21.x |
| Forge | 1.19.x、1.18.x、1.20.1 |
`;

const app = {
  workspace: { trigger() {}, openLinkText() {} },
  vault: {
    getAbstractFileByPath: (p) => (p === NOTE ? { isTFile: true, path: p } : null),
    cachedRead: async () => content,
    adapter: {},
  },
  metadataCache: {
    getFirstLinkpathDest: () => null,
    getFileCache: () => ({ frontmatter, embeds: [{ link: COVER }] }),
  },
};

test("takes the cover from the note body when frontmatter has none", async () => {
  const renderer = new CardRendererImpl(app, () => ({ cardFields: { mod: {} } }));
  const el = new FakeEl("div");
  await renderer.renderCard("mod", `note: ${NOTE}`, el, { sourcePath: "note.md" });

  const img = el.queryAll("cv-mod-cover-img")[0];
  assert.ok(img, "封面 img 应该存在（否则就只剩首字占位）");
  assert.equal(img.attrs.src, COVER);
  // 不再渲染首字占位
  assert.equal(el.queryAll("cv-mod-cover-text").length, 0);
});

test("fills 分类 / 作者 / 运行环境 / 支持版本 from the note tables", async () => {
  const renderer = new CardRendererImpl(app, () => ({ cardFields: { mod: {} } }));
  const el = new FakeEl("div");
  await renderer.renderCard("mod", `note: ${NOTE}`, el, { sourcePath: "note.md" });
  const text = el.textContent();

  // 分类：用表格里的「分类」覆盖 frontmatter 的「类型: 模组」
  assert.match(text, /装饰Mod、资源、结构、生物、食物、模型、建材/);

  // 作者：只显示前 4 位 + 等 N 人
  assert.match(text, /SameButDifferent（所有者）、Avila27（美术）、crispytwig（美术）、irishjevil（美术） 等 5 人/);

  // 运行环境：拆成两个胶囊
  const chips = el.queryAll("cv-mod-chip").map((c) => c.text);
  assert.ok(chips.includes("客户端需装"));
  assert.ok(chips.includes("服务端需装"));

  // 支持版本：三张表合并去重
  const versions = el.queryAll("cv-mod-version").map((v) => v.text);
  assert.deepEqual(versions, ["26.x", "1.21.x", "1.19.x", "1.18.x", "1.20.1"]);

  // 状态沿用 frontmatter / 表格都可以
  assert.match(text, /活跃/);
});

test("explicit cover in the code block wins over the note embed", async () => {
  const renderer = new CardRendererImpl(app, () => ({ cardFields: { mod: {} } }));
  const el = new FakeEl("div");
  await renderer.renderCard(
    "mod",
    `note: ${NOTE}\nposter: Resources/game/assets/ecologics.png`,
    el,
    { sourcePath: "note.md" }
  );
  const img = el.queryAll("cv-mod-cover-img")[0];
  assert.match(img.attrs.src, /ecologics\.png$/);
});
