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
            export function normalizePath(path) { return path; }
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
    this.listeners = [];
    this.scrollHeight = 0;
    this.clientHeight = 0;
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
  hasClass(cls) {
    return this.classes.includes(cls);
  }
  setText(value) {
    this.text = String(value);
    return this;
  }
  addEventListener(type, fn) {
    this.listeners.push({ type, fn });
  }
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

const app = {
  workspace: { trigger() {}, openLinkText() {} },
  vault: { getAbstractFileByPath: () => null, adapter: {} },
  metadataCache: { getFirstLinkpathDest: () => null, getFileCache: () => null },
};

async function renderMovie(extra = "") {
  const renderer = new CardRendererImpl(app, () => ({ cardFields: {} }));
  const el = new FakeEl("div");
  await renderer.renderCard(
    "movie",
    `title: 信条\nid: 3541415\nposter: Resources/movie/assets/信条/cover.jpg\noverview: 一段很长的简介${"…".repeat(80)}${extra}`,
    el,
    { sourcePath: "note.md" }
  );
  return el;
}

function makeEvent() {
  return {
    stopped: false,
    prevented: false,
    stopPropagation() {
      this.stopped = true;
    },
    preventDefault() {
      this.prevented = true;
    },
  };
}

test("clicking the poster opens a lightbox instead of navigating", async () => {
  const appended = [];
  const docListeners = [];
  globalThis.document = {
    createElement: (tag) => {
      const el = {
        tagName: tag,
        className: "",
        textContent: "",
        children: [],
        listeners: [],
        appendChild(child) {
          this.children.push(child);
        },
        addEventListener(type, fn) {
          this.listeners.push({ type, fn });
        },
        remove() {
          this.removed = true;
        },
      };
      return el;
    },
    addEventListener: (type, fn) => docListeners.push({ type, fn }),
    removeEventListener: () => {},
    body: { appendChild: (el) => appended.push(el) },
  };

  const el = await renderMovie();
  const poster = el.byClass("card-viewer-poster-image")[0];
  assert.ok(poster.onclick, "海报应该绑了点击事件");
  assert.ok(poster.hasClass("card-viewer-poster-zoomable"));

  const event = makeEvent();
  poster.onclick(event);

  assert.equal(event.stopped, true, "要拦掉冒泡，否则会触发整卡跳转");
  assert.equal(appended.length, 1);
  const overlay = appended[0];
  assert.equal(overlay.className, "card-viewer-lightbox");
  assert.equal(overlay.children[0].src, "Resources/movie/assets/信条/cover.jpg");

  // Esc 关掉
  const keydown = docListeners.find((l) => l.type === "keydown");
  keydown.fn({ key: "Escape" });
  assert.equal(overlay.removed, true);
  delete globalThis.document;
});

test("long overview gets a 展开全文 button, short one stays collapsed", async () => {
  const el = await renderMovie();
  const textEl = el.byClass("card-viewer-overview-text")[0];
  const toggle = el.byClass("card-viewer-overview-toggle")[0];

  assert.ok(toggle, "应该渲染展开按钮");
  assert.equal(toggle.hasClass("is-hidden"), true, "没溢出时按钮先藏着");

  // 模拟真实布局：3 行装不下
  textEl.scrollHeight = 180;
  textEl.clientHeight = 60;

  toggle.onclick(makeEvent());
  assert.equal(textEl.hasClass("is-expanded"), true);
  assert.equal(toggle.text, "收起");
  assert.equal(toggle.hasClass("is-hidden"), false);

  toggle.onclick(makeEvent());
  assert.equal(textEl.hasClass("is-expanded"), false);
  assert.equal(toggle.text, "展开全文");
  assert.equal(toggle.hasClass("is-hidden"), false, "确实溢出了，按钮要留着");
});

test("clicking the card does nothing while text is selected, and uses noopener otherwise", async () => {
  const opened = [];
  globalThis.window = {
    open: (...args) => opened.push(args),
    getSelection: () => ({ toString: () => globalThis.__selection || "" }),
  };

  const el = await renderMovie();
  const cardEl = el.byClass("card-viewer-card")[0];
  const clickHandlers = cardEl.listeners.filter((l) => l.type === "click");
  assert.equal(clickHandlers.length, 1);

  // 正在划词 → 不跳转
  globalThis.__selection = "一段很长的简介";
  clickHandlers[0].fn(makeEvent());
  assert.equal(opened.length, 0, "划词时不应该打开链接");

  // 没有选中 → 正常跳转，并且带 noopener
  globalThis.__selection = "";
  clickHandlers[0].fn(makeEvent());
  assert.deepEqual(opened[0], ["https://www.themoviedb.org/movie/3541415", "_blank", "noopener"]);

  delete globalThis.window;
  delete globalThis.__selection;
});
