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

const emptyApp = {
  workspace: { trigger() {}, openLinkText() {} },
  vault: { getAbstractFileByPath: () => null, adapter: {} },
  metadataCache: { getFirstLinkpathDest: () => null, getFileCache: () => null },
};

async function render(type, source, settings, app = emptyApp) {
  const renderer = new CardRendererImpl(app, () => settings);
  const el = new FakeEl("div");
  await renderer.renderCard(type, source, el, { sourcePath: "note.md" });
  return el;
}

test("renders a custom field defined in the settings (classic card)", async () => {
  const el = await render("movie", "title: 信条\n观影渠道: 影院 IMAX\n我的标签: 二刷", {
    cardFields: { movie: {} },
    extraFields: { movie: [{ key: "观影渠道", label: "渠道" }] },
  });
  const text = el.textContent();

  assert.match(text, /渠道/);
  assert.match(text, /影院 IMAX/);
  assert.doesNotMatch(text, /我的标签/);   // 没在设置里登记的 extra 不渲染
});

test("renames a built-in field label", async () => {
  const el = await render(
    "movie",
    "title: 信条\ndirector: 诺兰\nactor: 华盛顿",
    {
      cardFields: { movie: {} },
      fieldLabels: { movie: { director: "导演们", actor: "演员表" } },
    }
  );
  const text = el.textContent();
  assert.match(text, /导演们/);
  assert.match(text, /演员表/);
  assert.doesNotMatch(text, /导演: /);
  assert.doesNotMatch(text, /主演: /);
});

test("custom field falls back to the note frontmatter", async () => {
  const note = "Resources/book/三体.md";
  const app = {
    workspace: { trigger() {}, openLinkText() {} },
    vault: {
      getAbstractFileByPath: (p) => (p === note ? { isTFile: true, path: p } : null),
      cachedRead: async () => "",
      adapter: {},
    },
    metadataCache: {
      getFirstLinkpathDest: () => null,
      getFileCache: () => ({ frontmatter: { title: "三体", binding: "平装", price: "23" } }),
    },
  };

  const el = await render(
    "book",
    `note: ${note}`,
    {
      cardFields: { book: {} },
      extraFields: { book: [{ key: "binding", label: "装帧" }] },
    },
    app
  );
  const text = el.textContent();
  assert.match(text, /装帧/);
  assert.match(text, /平装/);
});

test("custom field shows up in the mod card grid", async () => {
  const el = await render(
    "mod",
    "title: 丰富的生态\n下载来源: CurseForge",
    {
      cardFields: { mod: {} },
      extraFields: { mod: [{ key: "下载来源", label: "来源渠道" }] },
    }
  );
  const keys = el.queryAll("cv-mod-k").map((k) => k.text);
  const values = el.queryAll("cv-mod-v").map((v) => v.text);
  assert.ok(keys.includes("来源渠道"));
  assert.ok(values.includes("CurseForge"));
});
