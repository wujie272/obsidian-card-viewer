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
              static [Symbol.hasInstance](value) { return value?.isTFile === true; }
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

const movieFrontmatter = {
  doubanId: 30444960,
  title: "信条",
  originalTitle: "Tenet",
  type: "movie",
  score: 7.6,
  cover: "Resources/movie/assets/信条/cover.jpg",
  genre: "剧情，动作，科幻",
  datePublished: "2020-08-26",
  url: "https://movie.douban.com/subject/30444960/",
  director: "克里斯托弗·诺兰",
  actor:
    "约翰·大卫·华盛顿，罗伯特·帕丁森，伊丽莎白·德比齐，肯尼思·布拉纳，\"亚伦·泰勒-约翰逊\"，迪宝·卡帕蒂娅，克莱曼丝·波西",
  country: "美国，英国",
  time: "150分钟",
  desc: "乌克兰基辅国家歌剧院，一伙蒙面歹徒突然闯入演出大厅，\n挟持在场数百名音乐家和观众。",
};

function makeApp(frontmatter, path = "Resources/movie/信条.md") {
  return {
    workspace: { trigger() {}, openLinkText() {} },
    vault: {
      getAbstractFileByPath: (p) => (p === path ? { isTFile: true, path: p } : null),
      adapter: {},
    },
    metadataCache: {
      getFirstLinkpathDest: () => null,
      getFileCache: () => ({ frontmatter }),
    },
  };
}

test("fills a movie card from a douban note frontmatter", async () => {
  const app = makeApp(movieFrontmatter);
  const renderer = new CardRendererImpl(app, () => ({ cardFields: { movie: {} } }));
  const el = new FakeEl("div");
  await renderer.renderCard(
    "movie",
    "note: Resources/movie/信条.md",
    el,
    { sourcePath: "note.md" }
  );
  const text = el.textContent();

  assert.match(text, /信条/);
  assert.match(text, /Tenet/);                 // originalTitle → 标题下的原名
  assert.match(text, /7\.6/);                  // score → 评分
  assert.match(text, /2020-08-26/);            // datePublished
  assert.match(text, /美国，英国/);             // country → 地区
  assert.match(text, /150分钟/);                // time → 时长
  assert.match(text, /克里斯托弗·诺兰/);        // director
  assert.match(text, /等 7 人/);                // 主演裁到前 6 个，带「等 7 人」
  assert.match(text, /挟持在场/);              // desc → 简介
  assert.match(text, /演出大厅， 挟持/);        // 换行被压成一个空格
  assert.match(text, /剧情/);                   // genre → 类型标签
});

test("director / actor respect the field toggles", async () => {
  const app = makeApp(movieFrontmatter);
  const renderer = new CardRendererImpl(app, () => ({
    cardFields: { movie: { director: false, actor: false } },
  }));
  const el = new FakeEl("div");
  await renderer.renderCard("movie", "note: Resources/movie/信条.md", el, {
    sourcePath: "note.md",
  });
  const text = el.textContent();
  assert.doesNotMatch(text, /克里斯托弗·诺兰/);
  assert.doesNotMatch(text, /罗伯特·帕丁森/);
  assert.match(text, /信条/);
});

test("explicit fields still win over the note frontmatter", async () => {
  const app = makeApp(movieFrontmatter);
  const renderer = new CardRendererImpl(app, () => ({}));
  const el = new FakeEl("div");
  await renderer.renderCard(
    "movie",
    "note: Resources/movie/信条.md\ntitle: 我自己写的标题\nrating: 9.9",
    el,
    { sourcePath: "note.md" }
  );
  const text = el.textContent();
  assert.match(text, /我自己写的标题/);
  assert.doesNotMatch(text, /信条/);
  assert.match(text, /9\.9/);
  assert.doesNotMatch(text, /7\.6/);
});
