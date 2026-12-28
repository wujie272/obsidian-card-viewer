import assert from "node:assert/strict";
import test from "node:test";
import { build } from "esbuild";

const buildResult = await build({
  entryPoints: ["src/utils/cardLink.ts"],
  bundle: true,
  format: "esm",
  platform: "node",
  write: false,
});

const moduleUrl = `data:text/javascript;base64,${Buffer.from(
  buildResult.outputFiles[0].text
).toString("base64")}`;
const { parseCardLink, prettifySlug, buildModCardBlock, buildNoteCardBlock } =
  await import(moduleUrl);

test("parses an mcmod entry link", () => {
  const info = parseCardLink("https://www.mcmod.cn/class/2021.html");
  assert.equal(info.source, "mcmod");
  assert.equal(info.id, "2021");
  assert.equal(info.url, "https://www.mcmod.cn/class/2021.html");
  assert.equal(info.title, undefined);
});

test("keeps the mcmod path segment (item / modpack)", () => {
  assert.equal(
    parseCardLink("https://www.mcmod.cn/item/12345.html").url,
    "https://www.mcmod.cn/item/12345.html"
  );
  assert.equal(
    parseCardLink("mcmod.cn/modpack/66.html").url,
    "https://www.mcmod.cn/modpack/66.html"
  );
});

test("parses modrinth and curseforge links incl. title guess", () => {
  const modrinth = parseCardLink("https://modrinth.com/mod/sodium-extra");
  assert.equal(modrinth.source, "modrinth");
  assert.equal(modrinth.id, "sodium-extra");
  assert.equal(modrinth.url, "https://modrinth.com/mod/sodium-extra");
  assert.equal(modrinth.title, "Sodium Extra");

  const cf = parseCardLink("https://www.curseforge.com/minecraft/mc-mods/jei");
  assert.equal(cf.source, "curseforge");
  assert.equal(cf.id, "jei");
  assert.equal(cf.url, "https://www.curseforge.com/minecraft/mc-mods/jei");
  assert.equal(cf.title, "Jei");
});

test("ignores query strings, hashes and surrounding text", () => {
  const info = parseCardLink(
    "看这个模组 https://www.mcmod.cn/class/2021.html?jump=1#comment 特别好用"
  );
  assert.equal(info.url, "https://www.mcmod.cn/class/2021.html");
  assert.equal(info.id, "2021");
});

test("returns null for non-links", () => {
  assert.equal(parseCardLink(""), null);
  assert.equal(parseCardLink("   "), null);
  assert.equal(parseCardLink("https://example.com/whatever"), null);
  assert.equal(parseCardLink("这只是一段普通文本"), null);
});

test("prettifies slugs", () => {
  assert.equal(prettifySlug("sodium-extra"), "Sodium Extra");
  assert.equal(prettifySlug("create_additions"), "Create Additions");
});

test("builds the code blocks", () => {
  assert.equal(
    buildNoteCardBlock("我的世界/模组/机械动力.md"),
    ["```card-mod", "note: 我的世界/模组/机械动力.md", "```"].join("\n")
  );

  assert.equal(
    buildModCardBlock(parseCardLink("https://modrinth.com/mod/sodium")),
    [
      "```card-mod",
      "source: modrinth",
      "id: sodium",
      "title: Sodium",
      "external_url: https://modrinth.com/mod/sodium",
      "```",
    ].join("\n")
  );

  // mcmod 猜不出标题，就不写 title 行
  assert.equal(
    buildModCardBlock(parseCardLink("https://www.mcmod.cn/class/2021.html")),
    [
      "```card-mod",
      "source: mcmod",
      "id: 2021",
      "external_url: https://www.mcmod.cn/class/2021.html",
      "```",
    ].join("\n")
  );
});
