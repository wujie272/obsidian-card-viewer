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
            export function requestUrl(param) {
              globalThis.__lastRequest = param;
              const impl = globalThis.__requestUrlImpl;
              return impl ? impl(param) : Promise.resolve({ status: 404, headers: {}, arrayBuffer: new ArrayBuffer(0) });
            }
            export function setIcon() {}
            export const Keymap = { isModEvent: () => false };
            export class TFile {
              static [Symbol.hasInstance](value) {
                return value?.isTFile === true;
              }
            }
            export function normalizePath(path) {
              return path.replace(/\\\\/g, "/").replace(/\\/+/g, "/").replace(/\\/$/, "");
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

const modSource = `title: 机械动力
title_en: Create
source: mcmod
id: 2021
platform: 客户端 / 服务端
loader: Forge / Fabric
env: 客户端, 服务端
status: 活跃
open_source: 开源
categories: 科技, 物流
versions: 1.20.1, 1.19.2 1.18.2
author: simibubi
downloads: 1.2亿
license: MIT
tags: 自动化, 齿轮
updated: 2026-12
overview: 一套以齿轮与应力为核心的机械自动化模组。`;

const emptyApp = {
  workspace: { trigger() {}, openLinkText() {} },
  vault: { getAbstractFileByPath: () => null, adapter: {} },
  metadataCache: { getFirstLinkpathDest: () => null, getFileCache: () => null },
};

async function renderMod(source, settings = {}, app = emptyApp) {
  const renderer = new CardRendererImpl(app, () => settings);
  const el = new FakeEl("div");
  await renderer.renderCard("mod", source, el, { sourcePath: "note.md" });
  return el;
}

test("renders a mod card from explicit fields", async () => {
  const el = await renderMod(modSource, { cardFields: { mod: {} } });
  const text = el.textContent();

  assert.equal(el.queryAll("cv-mod").length, 1);
  assert.match(text, /机械动力/);
  assert.match(text, /Create/);
  assert.match(text, /simibubi/);
  assert.match(text, /1\.2亿/);
  assert.match(text, /自动化, 齿轮/);
  assert.match(text, /以齿轮与应力为核心的机械自动化模组/);

  // 来源走「高亮胶囊」，平台 / 环境 / 状态走普通胶囊
  assert.deepEqual(
    el.queryAll("is-key").map((c) => c.text),
    ["MC百科"]
  );
  const chips = el.queryAll("cv-mod-chip").map((c) => c.text);
  ["客户端 / 服务端", "客户端", "服务端", "活跃"].forEach((c) => {
    assert.ok(chips.includes(c), `缺少胶囊: ${c}`);
  });

  // 加载器单独一行，排在 MC 版本上面
  assert.deepEqual(
    el.queryAll("cv-mod-loader").map((c) => c.text),
    ["Forge", "Fabric"]
  );
  const rows = el.queryAll("cv-mod")[0].children.map((c) => c.classes.join(" "));
  const loaderRow = rows.findIndex((c) => c.includes("cv-mod-loaders"));
  const versionRow = rows.findIndex((c) => c.includes("cv-mod-versions"));
  assert.ok(loaderRow >= 0 && versionRow >= 0, "加载器行 / 版本行都应存在");
  assert.ok(loaderRow < versionRow, "加载器行要在 MC 版本上面");

  // MC 版本拆成三颗
  assert.deepEqual(
    el.queryAll("cv-mod-version").map((v) => v.text),
    ["1.20.1", "1.19.2", "1.18.2"]
  );

  // 信息网格
  const keys = el.queryAll("cv-mod-k").map((k) => k.text);
  assert.deepEqual(keys, ["分类", "作者", "开源", "下载量", "许可", "标签", "更新"]);

  // 底部不再有来源按钮（点卡片本身跳转），只留 ID
  assert.equal(el.queryAll("cv-mod-btn").length, 0);
  assert.equal(el.queryAll("cv-mod-id")[0].text, "ID 2021");
});

test("respects field visibility for mod cards", async () => {
  const el = await renderMod(modSource, {
    cardFields: {
      mod: {
        versions: false,
        loader: false,
        downloads: false,
        tags: false,
        overview: false,
      },
    },
  });
  const text = el.textContent();

  assert.doesNotMatch(text, /MC 版本|1\.20\.1/);
  assert.doesNotMatch(text, /Forge|Fabric/);
  assert.doesNotMatch(text, /下载量|1\.2亿/);
  assert.doesNotMatch(text, /自动化/);
  assert.doesNotMatch(text, /机械自动化模组/);
  assert.match(text, /机械动力/);
  assert.match(text, /分类/);
});

test("fills missing fields from the mcmod-wiki note frontmatter", async () => {
  const frontmatter = {
    title: "钠 · 抬头显示",
    aliases: ["Sodium"],
    来源: "MC百科",
    mcmod: "https://www.mcmod.cn/class/1407.html",
    类型: "模组",
    平台: "客户端",
    运作方式: "Fabric",
    状态: "活跃",
    标签: ["优化", "渲染"],
  };
  const fakeFile = { isTFile: true, path: "MC/钠.md" };
  const app = {
    workspace: { trigger() {}, openLinkText() {} },
    vault: { getAbstractFileByPath: (p) => (p === "MC/钠.md" ? fakeFile : null) },
    metadataCache: {
      getFirstLinkpathDest: () => null,
      getFileCache: () => ({ frontmatter }),
    },
  };

  const el = await renderMod("note: MC/钠.md\ndownloads: 3000万", {}, app);
  const text = el.textContent();

  assert.match(text, /钠 · 抬头显示/);      // title
  assert.match(text, /Sodium/);             // aliases[0] → 英文名
  assert.match(text, /MC百科/);              // 来源映射成 source=mcmod
  assert.match(text, /Fabric/);             // 运作方式 → 加载器胶囊
  assert.match(text, /优化, 渲染/);          // 标签数组合并
  assert.match(text, /3000万/);              // 代码块里显式写的优先
  assert.equal(el.queryAll("cv-mod-btn").length, 0);
  assert.equal(el.queryAll("cv-mod-id")[0].text, "ID 1407");
});

test("explicit fields win over the note frontmatter", async () => {
  const app = {
    workspace: { trigger() {}, openLinkText() {} },
    vault: { getAbstractFileByPath: () => ({ isTFile: true }) },
    metadataCache: {
      getFirstLinkpathDest: () => null,
      getFileCache: () => ({ frontmatter: { title: "旧标题", 状态: "停更" } }),
    },
  };
  const el = await renderMod(
    "note: MC/x.md\ntitle: 新标题\nstatus: 活跃",
    {},
    app
  );
  const text = el.textContent();
  assert.match(text, /新标题/);
  assert.doesNotMatch(text, /旧标题/);
  assert.match(text, /活跃/);
  assert.doesNotMatch(text, /停更/);
});
