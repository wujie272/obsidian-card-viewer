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
            export function normalizePath(p) { return p; }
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
  constructor(tagName, opts = {}) {
    this.tagName = tagName;
    this.children = [];
    this.classes = opts.cls ? String(opts.cls).split(/\s+/).filter(Boolean) : [];
    this.text = opts.text ? String(opts.text) : "";
    this.attrs = opts.attr || {};
    this.style = {};
  }
  createEl(tagName, opts = {}) {
    const el = new FakeEl(tagName, opts);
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
  byClass(cls, hits = []) {
    for (const child of this.children) {
      if (child.classes.includes(cls)) hits.push(child);
      child.byClass(cls, hits);
    }
    return hits;
  }
  textContent() {
    return [this.text, ...this.children.map((c) => c.textContent())]
      .filter(Boolean)
      .join(" | ");
  }
}

const NOTE = "Resources/game/Minecraft/别的模板的模组.md";

const frontmatter = {
  title: "别的模板的模组",
  authors: ["张三", "李四"],
  type: "模组",
  platform: "JAVA版",
  加载器: "Fabric, Quilt",
  status: "维护中",
  categories: "优化、渲染",
  tags: ["性能", "客户端"],
  open_source: "开源",
  站点: "mcmod",
  source: "https://www.mcmod.cn/class/999.html",
  versions: "Forge：1.20.1 / 1.19.2；Fabric：1.21",
};

const app = {
  workspace: { trigger() {}, openLinkText() {} },
  vault: {
    getAbstractFileByPath: (p) => (p === NOTE ? { isTFile: true, path: p } : null),
    cachedRead: async () => "",
    adapter: {},
  },
  metadataCache: {
    getFirstLinkpathDest: () => null,
    getFileCache: () => ({ frontmatter }),
  },
};

async function renderMod() {
  const renderer = new CardRendererImpl(app, () => ({ cardFields: {} }));
  const el = new FakeEl("div");
  await renderer.renderCard("mod", `note: ${NOTE}`, el, { sourcePath: "note.md" });
  return el;
}

test("英文键 / 变体键都能补上 mod 字段", async () => {
  const el = await renderMod();

  assert.equal(el.byClass("cv-mod-loader").map((c) => c.text).join(","), "Fabric,Quilt");
  const versions = el.byClass("cv-mod-version").map((v) => v.text);
  assert.deepEqual(versions, ["1.20.1", "1.19.2", "1.21"]);

  const text = el.textContent();
  assert.match(text, /张三、李四/); // authors（复数键）会被 limitList 用顿号拼起来
  assert.match(text, /JAVA版/); // platform（英文键）
  assert.match(text, /维护中/); // status（英文键）
  assert.match(text, /开源/); // open_source
  assert.match(text, /优化、渲染/); // categories（英文键）
  assert.match(text, /性能, 客户端/); // tags（英文键）
});

test("来源标签写 站点 / mcmod 也能认出源站，source 里的链接当外链", async () => {
  const app2 = {
    ...app,
    metadataCache: {
      getFirstLinkpathDest: () => null,
      getFileCache: () => ({
        frontmatter: { ...frontmatter, 站点: "mcmod", source: "https://www.mcmod.cn/class/999.html" },
      }),
    },
  };
  const renderer = new CardRendererImpl(app2, () => ({ cardFields: {} }));
  const el = new FakeEl("div");
  await renderer.renderCard("mod", `note: ${NOTE}`, el, { sourcePath: "note.md" });

  const keys = el.byClass("cv-mod-chip").map((c) => c.text);
  assert.ok(keys.includes("MC百科"), "站点: mcmod → 识别为 MC百科");
});
