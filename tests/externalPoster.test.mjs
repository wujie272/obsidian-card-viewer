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
            export function requestUrl(param) {
              globalThis.__requests.push(param);
              const impl = globalThis.__requestUrlImpl;
              return impl
                ? impl(param)
                : Promise.resolve({ status: 404, headers: {}, arrayBuffer: new ArrayBuffer(0) });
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
  getAttribute(name) {
    return this.attrs[name] === undefined ? null : this.attrs[name];
  }
  setAttribute(name, value) {
    this.attrs[name] = String(value);
  }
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

const NOTE = "Resources/book/The Compendium of Rubber Garment Making.md";
const POSTER =
  "https://www.catastacharisma.com/uploads/4/2/3/7/4237228/s870929905440228550_p6_i1_w2222.png";

const frontmatter = {
  doubanId: null,
  title: "The Compendium of Rubber Garment Making",
  image: POSTER,
  type: "book",
  author: [{ name: "Heath Clark" }],
  pages: 668,
};

function makeApp() {
  return {
    workspace: { trigger() {}, openLinkText() {} },
    vault: {
      getAbstractFileByPath: (p) => (p === NOTE ? { isTFile: true, path: p } : null),
      adapter: {},
    },
    metadataCache: {
      getFirstLinkpathDest: () => null,
      getFileCache: () => ({ frontmatter }),
    },
  };
}

function pngBuffer() {
  return new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]).buffer;
}

test("downloads an external cover with requestUrl and inlines it as a data URL", async () => {
  globalThis.__requests = [];
  globalThis.__requestUrlImpl = () =>
    Promise.resolve({
      status: 200,
      headers: { "content-type": "image/png" },
      arrayBuffer: pngBuffer(),
    });

  const renderer = new CardRendererImpl(makeApp(), () => ({ cardFields: { book: {} } }));
  const el = new FakeEl("div");
  await renderer.renderCard("book", `note: ${NOTE}`, el, { sourcePath: "note.md" });

  const img = el.queryAll("card-viewer-poster-image")[0];
  assert.ok(img, "海报 img 应存在");
  assert.match(img.attrs.src, /^data:image\/png;base64,/);
  assert.equal(globalThis.__requests.length, 1);
  assert.equal(globalThis.__requests[0].url, POSTER);
});

test("sends a douban Referer, since doubanio returns 418 without one", async () => {
  globalThis.__requests = [];
  globalThis.__requestUrlImpl = () =>
    Promise.resolve({
      status: 200,
      headers: { "content-type": "image/jpeg" },
      arrayBuffer: pngBuffer(),
    });

  const doubanNote = "Resources/book/三体.md";
  const app = {
    workspace: { trigger() {}, openLinkText() {} },
    vault: {
      getAbstractFileByPath: (p) => (p === doubanNote ? { isTFile: true, path: p } : null),
      adapter: {},
    },
    metadataCache: {
      getFirstLinkpathDest: () => null,
      getFileCache: () => ({
        frontmatter: {
          title: "三体",
          type: "book",
          image: "https://img3.doubanio.com/lpic/s33299132.jpg",
        },
      }),
    },
  };

  const renderer = new CardRendererImpl(app, () => ({}));
  const el = new FakeEl("div");
  await renderer.renderCard("book", `note: ${doubanNote}`, el, { sourcePath: "note.md" });

  assert.equal(globalThis.__requests[0].headers.Referer, "https://book.douban.com/");
  assert.match(
    el.queryAll("card-viewer-poster-image")[0].attrs.src,
    /^data:image\/jpeg;base64,/
  );
});

test("keeps the original URL and offers a link when the download fails", async () => {
  globalThis.__requests = [];
  globalThis.__requestUrlImpl = () =>
    Promise.resolve({ status: 500, headers: {}, arrayBuffer: new ArrayBuffer(0) });

  const renderer = new CardRendererImpl(makeApp(), () => ({}));
  const el = new FakeEl("div");
  await renderer.renderCard("book", `note: ${NOTE}`, el, { sourcePath: "note.md" });

  const img = el.queryAll("card-viewer-poster-image")[0];
  assert.equal(img.attrs.src, POSTER);

  img.onerror(); // 模拟浏览器加载失败
  const link = el.queryAll("card-viewer-error-link")[0];
  assert.equal(link.text, "打开原图");
  assert.equal(link.attrs.href, POSTER);
});

test("caches the fetched image, so re-rendering does not refetch", async () => {
  globalThis.__requests = [];
  globalThis.__requestUrlImpl = () =>
    Promise.resolve({
      status: 200,
      headers: { "content-type": "image/png" },
      arrayBuffer: pngBuffer(),
    });

  const renderer = new CardRendererImpl(makeApp(), () => ({}));
  for (let i = 0; i < 3; i++) {
    const el = new FakeEl("div");
    await renderer.renderCard("book", `note: ${NOTE}`, el, { sourcePath: "note.md" });
  }
  assert.equal(globalThis.__requests.length, 1);
});
