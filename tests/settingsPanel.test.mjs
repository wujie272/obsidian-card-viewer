import assert from "node:assert/strict";
import test from "node:test";
import { build } from "esbuild";

const buildResult = await build({
  entryPoints: ["src/settings/settingTab.ts"],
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
            export class Modal { constructor(){} open(){} close(){} }
            export class Notice { constructor(msg){ this.msg = msg; } }
            export class PluginSettingTab {
              constructor(app, plugin){ this.app = app; this.plugin = plugin; }
            }
            export class Setting {
              constructor(containerEl){
                this.containerEl = containerEl;
                this.components = [];
                if (containerEl && containerEl.__settings) containerEl.__settings.push(this);
              }
              setName(v){ this.name = v; return this; }
              setDesc(v){ this.desc = v; return this; }
              addToggle(cb){
                const c = { type: "toggle", value: false };
                c.setValue = (v) => { c.value = v; return c; };
                c.onChange = (fn) => { c.change = fn; return c; };
                cb(c); this.components.push(c); return this;
              }
              addText(cb){
                const c = { type: "text", value: "" };
                c.setPlaceholder = (v) => { c.placeholder = v; return c; };
                c.setValue = (v) => { c.value = v; return c; };
                c.onChange = (fn) => { c.change = fn; return c; };
                cb(c); this.components.push(c); return this;
              }
              addButton(cb){
                const c = { type: "button" };
                c.setButtonText = (v) => { c.text = v; return c; };
                c.setCta = () => c;
                c.setIcon = (v) => { c.icon = v; return c; };
                c.setTooltip = (v) => { c.tooltip = v; return c; };
                c.onClick = (fn) => { c.click = fn; return c; };
                cb(c); this.components.push(c); return this;
              }
              addExtraButton(cb){
                const c = { type: "extra" };
                c.setIcon = (v) => { c.icon = v; return c; };
                c.setTooltip = (v) => { c.tooltip = v; return c; };
                c.onClick = (fn) => { c.click = fn; return c; };
                cb(c); this.components.push(c); return this;
              }
              addDropdown(cb){
                const c = { type: "dropdown", options: [] };
                c.addOption = (v, t) => { c.options.push([v, t]); return c; };
                c.setValue = (v) => { c.value = v; return c; };
                c.onChange = (fn) => { c.change = fn; return c; };
                cb(c); this.components.push(c); return this;
              }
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
const { CardViewerSettingTab } = await import(moduleUrl);

class FakeEl {
  constructor(tagName, opts = {}) {
    this.tagName = tagName;
    this.children = [];
    this.classes = opts.cls ? String(opts.cls).split(/\s+/).filter(Boolean) : [];
    this.text = opts.text ? String(opts.text) : "";
    this.attrs = opts.attr || {};
    this.style = {};
    this.__settings = [];
    this.scrollTop = 0;
    this.parentElement = null;
    this.value = "";
  }
  createEl(tagName, opts = {}) {
    const el = new FakeEl(tagName, opts);
    el.parentElement = this;
    this.children.push(el);
    return el;
  }
  createSpan(opts = {}) {
    return this.createEl("span", opts);
  }
  empty() {
    this.children = [];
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
  focus() {}
  textContent() {
    return [this.text, ...this.children.map((c) => c.textContent())]
      .filter(Boolean)
      .join(" | ");
  }
  findAll(predicate, hits = []) {
    for (const child of this.children) {
      if (predicate(child)) hits.push(child);
      child.findAll(predicate, hits);
    }
    return hits;
  }
  byClass(cls) {
    return this.findAll((el) => el.classes.includes(cls));
  }
  /** 这个节点下所有 Setting 实例（含设置项，供测试点击/断言用） */
  settings() {
    return this.findAll((el) => el.__settings && el.__settings.length > 0).flatMap(
      (el) => el.__settings
    );
  }
}

function makePlugin(overrides = {}) {
  return {
    manifest: { id: "card-viewer" },
    app: { workspace: { trigger() {} } },
    settings: {
      enableHtmlParsing: true,
      requireHtmlPreviewMarker: false,
      posterAltMode: "title",
      localImagePathPrefix: "",
      cardFields: { book: { isbn: false } },
      extraFields: {},
      fieldLabels: {},
    },
    saved: 0,
    async saveSettings() {
      this.saved++;
    },
    ...overrides,
  };
}

function selectTab(containerEl, label) {
  const tab = containerEl
    .byClass("card-viewer-type-tab")
    .find((t) => t.textContent().includes(label));
  tab.onclick();
  return tab;
}

function makeTab(plugin) {
  const tab = new CardViewerSettingTab(plugin.app, plugin);
  const containerEl = new FakeEl("div");
  const scroller = new FakeEl("div");
  containerEl.parentElement = scroller;
  tab.containerEl = containerEl;
  return { tab, containerEl, scroller };
}

test("only the active card type's fields are rendered, and tabs carry hidden counts", () => {
  const { tab, containerEl } = makeTab(makePlugin());
  tab.display();

  const tabs = containerEl.byClass("card-viewer-type-tab");
  assert.equal(tabs.length, 6, "应该有 6 个类型切换按钮");
  assert.equal(tabs[0].classes.includes("is-active"), true, "默认停在第一个类型");

  const panel = containerEl.byClass("card-viewer-type-panel")[0];
  const fieldRows = panel.byClass("card-viewer-field-row");
  assert.equal(fieldRows.length, 8, "电影 8 个字段，别的类型不渲染");

  // 书籍关了一个字段 → tab 上带 -1
  const bookTab = tabs.find((t) => t.textContent().includes("书籍"));
  assert.match(bookTab.textContent(), /-1/);
});

test("clicking a type tab switches the panel", () => {
  const { tab, containerEl } = makeTab(makePlugin());
  tab.display();

  const tabs = containerEl.byClass("card-viewer-type-tab");
  const bookTab = tabs.find((t) => t.textContent().includes("书籍"));
  bookTab.onclick();

  const panel = containerEl.byClass("card-viewer-type-panel")[0];
  const names = panel.byClass("card-viewer-field-row").flatMap((row) =>
    row.__settings.map((s) => s.name)
  );
  assert.deepEqual(names, ["日期", "作者", "出版社", "ISBN", "页数", "评分", "类型", "简介"]);
});

test("typing in the search box filters fields across every type", () => {
  const { tab, containerEl } = makeTab(makePlugin());
  tab.display();

  const searchSetting = containerEl
    .byClass("card-viewer-settings-search")[0]
    .__settings[0];
  const textComponent = searchSetting.components.find((c) => c.type === "text");
  textComponent.change("作者");

  const results = containerEl.byClass("card-viewer-search-results")[0];
  const tabs = containerEl.byClass("card-viewer-type-tabs")[0];
  assert.equal(results.style.display, "");
  assert.equal(tabs.style.display, "none", "搜索时隐藏类型切换条");

  const labels = results.byClass("card-viewer-field-row").flatMap((row) =>
    row.__settings.map((s) => s.name)
  );
  assert.equal(labels.length, 4, "电影/剧集/书籍/音乐 都有「作者」");
  assert.equal(labels.every((n) => n === "作者"), true);

  // 清空搜索回到 tab 模式
  textComponent.change("");
  assert.equal(results.style.display, "none");
  assert.equal(tabs.style.display, "");
});

test("✎ reveals the rename input and saves the custom label", async () => {
  const plugin = makePlugin();
  const { tab, containerEl } = makeTab(plugin);
  tab.display();
  selectTab(containerEl, "电影");

  const firstRow = containerEl.byClass("card-viewer-field-row")[0];
  const rowSetting = firstRow.__settings[0];
  const pencil = rowSetting.components.find((c) => c.type === "extra");
  const renameWrap = firstRow.byClass("card-viewer-field-rename")[0];
  assert.equal(renameWrap.style.display, "none", "默认收起输入框");

  pencil.click();
  assert.equal(renameWrap.style.display, "", "点了 ✎ 才展开");

  const input = renameWrap.children[0];
  input.value = "上映";
  await input.onchange();
  assert.equal(plugin.settings.fieldLabels.movie.release_date, "上映");
  assert.equal(plugin.saved > 0, true);
  assert.match(rowSetting.name, /日期（上映）/);
});

test("redisplay keeps the scroll position", () => {
  const { tab, containerEl } = makeTab(makePlugin());
  containerEl.scrollTop = 240;
  tab.display();
  assert.equal(containerEl.scrollTop, 240);
});

test("toggle changes are saved and the tab counts refresh", async () => {
  const plugin = makePlugin();
  const { tab, containerEl } = makeTab(plugin);
  tab.display();
  selectTab(containerEl, "电影");

  const row = containerEl.byClass("card-viewer-field-row")[0];
  const toggle = row.__settings[0].components.find((c) => c.type === "toggle");
  await toggle.change(false);
  assert.equal(plugin.settings.cardFields.movie.release_date, false);

  const movieTab = containerEl.byClass("card-viewer-type-tab")[0];
  assert.match(movieTab.textContent(), /-1/, "tab 上的隐藏计数要跟着刷新");
});
