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

const projectSource = `title: MC百科助手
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
features: 生成条目笔记：标题 / 分类 / 版本 / 封面 / 正文一次抓齐 | 原地刷新：只更新 frontmatter 和表格，正文不动 | 搜索并插入链接
install: BRAT → Add Beta plugin → wujie272/obsidian-mcmod-wiki`;

const app = {
  workspace: { trigger() {}, openLinkText() {} },
  vault: { getAbstractFileByPath: () => null, adapter: {} },
  metadataCache: { getFirstLinkpathDest: () => null },
};

async function renderProject(settings = {}) {
  const renderer = new CardRendererImpl(app, () => settings);
  const el = new FakeEl("div");
  await renderer.renderCard("project", projectSource, el, { sourcePath: "note.md" });
  return el;
}

test("renders the mcmod-wiki project card", async () => {
  const el = await renderProject({ cardFields: { project: {} } });
  const text = el.textContent();

  assert.equal(el.queryAll("cv-proj").length, 1);
  assert.match(text, /MC百科助手/);
  assert.match(text, /wujie272\/obsidian-mcmod-wiki/);
  assert.match(text, /v1\.6\.4/);
  assert.match(text, /by Jay/);
  assert.match(text, /MIT/);
  assert.match(text, /Obsidian ≥ 1\.4\.0/);
  assert.match(text, /最后更新 2026-12/);
  assert.match(text, /Add Beta plugin/);

  // 数据源走高亮胶囊，标签走普通胶囊
  const keyChips = el.queryAll("is-key").map((c) => c.text);
  assert.deepEqual(keyChips, ["MC百科", "Modrinth", "CurseForge"]);
  const chips = el.queryAll("cv-proj-chip").map((c) => c.text);
  assert.ok(chips.includes("minecraft"));

  // 功能列表拆成三条，“标题：说明”的标题加粗
  const items = el.queryAll("cv-proj-list")[0].children;
  assert.equal(items.length, 3);
  assert.equal(items[0].children[0].tagName, "b");
  assert.equal(items[0].children[0].text, "生成条目笔记");

  // 仓库链接由 repo 拼出来
  const links = el.queryAll("cv-proj-btn").map((a) => a.attrs.href);
  assert.deepEqual(links, [
    "https://github.com/wujie272/obsidian-mcmod-wiki",
    "https://github.com/wujie272/obsidian-mcmod-wiki/releases",
  ]);
});

test("respects field visibility for project cards", async () => {
  const el = await renderProject({
    cardFields: {
      project: { features: false, install: false, license: false, tags: false },
    },
  });
  const text = el.textContent();

  assert.doesNotMatch(text, /功能|生成条目笔记/);
  assert.doesNotMatch(text, /Add Beta plugin/);
  assert.doesNotMatch(text, /MIT/);
  assert.doesNotMatch(text, /minecraft/);
  // 剩下的照常
  assert.match(text, /MC百科助手/);
  assert.match(text, /最后更新 2026-12/);
});

test("falls back to a letter avatar when no icon is given", async () => {
  const renderer = new CardRendererImpl(app, () => ({}));
  const el = new FakeEl("div");
  await renderer.renderCard(
    "project",
    "title: 小工具\nrepo: foo/bar",
    el,
    { sourcePath: "note.md" }
  );
  const logoText = el.queryAll("cv-proj-logo-text")[0];
  assert.equal(logoText.text, "小");
});
