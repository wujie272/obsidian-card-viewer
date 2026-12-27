/**
 * 从链接 / 文本里识别模组条目，并拼出 card-mod 代码块。
 * 纯函数（不碰 Obsidian API），方便单测。
 */

import type { CardType } from "../types";

export type CardLinkSource = "mcmod" | "modrinth" | "curseforge";

export interface CardLinkInfo {
  source: CardLinkSource;
  /** mcmod 是数字 id，modrinth / curseforge 是 slug */
  id: string;
  /** 归一化后的条目链接 */
  url: string;
  /** 从 slug 猜的标题（mcmod 猜不出来） */
  title?: string;
}

interface LinkPattern {
  source: CardLinkSource;
  kind: string;
  pattern: RegExp;
}

const PATTERNS: LinkPattern[] = [
  {
    source: "mcmod",
    kind: "",
    pattern: /mcmod\.cn\/(class|item|modpack)\/(\d+)/i,
  },
  {
    source: "modrinth",
    kind: "mod",
    pattern: /modrinth\.com\/(mod|modpack|plugin|resourcepack|shader|datapack)\/([A-Za-z0-9_-]+)/i,
  },
  {
    source: "curseforge",
    kind: "mc-mods",
    pattern:
      /curseforge\.com\/minecraft\/(mc-mods|modpacks|texture-packs|worlds|bukkit-plugins)\/([A-Za-z0-9_-]+)/i,
  },
];

/** sodium-health → Sodium Health */
export function prettifySlug(slug: string): string {
  return slug
    .split(/[-_]+/)
    .filter((part) => part.length > 0)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function parseCardLink(input: string): CardLinkInfo | null {
  const text = String(input || "").trim();
  if (!text) return null;

  const urlMatch = text.match(/https?:\/\/[^\s"'<>]+/i);
  const raw = urlMatch ? urlMatch[0] : text;
  const clean = raw.replace(/[?#].*$/, "").replace(/\/+$/, "");

  for (const { source, kind, pattern } of PATTERNS) {
    const matched = clean.match(pattern);
    if (!matched) continue;

    const segment = matched[1].toLowerCase();
    const id = matched[2];

    if (source === "mcmod") {
      return {
        source,
        id,
        url: `https://www.mcmod.cn/${segment}/${id}.html`,
      };
    }
    if (source === "modrinth") {
      return {
        source,
        id,
        url: `https://modrinth.com/${segment}/${id}`,
        title: prettifySlug(id),
      };
    }
    return {
      source: "curseforge",
      id,
      url: `https://www.curseforge.com/minecraft/${segment || kind}/${id}`,
      title: prettifySlug(id),
    };
  }

  return null;
}

/** 根据笔记 frontmatter 猜该用哪种卡片 */
export function detectCardType(
  frontmatter: Record<string, unknown> | undefined | null
): CardType {
  if (!frontmatter) return "mod";

  if (frontmatter.mcmod || frontmatter.modrinth) return "mod";
  if (frontmatter.repo) return "project";

  const raw = String(frontmatter.type ?? frontmatter["类型"] ?? "").toLowerCase();
  if (raw.includes("teleplay") || raw.includes("tv") || raw.includes("剧集") || raw.includes("电视剧")) {
    return "tv";
  }
  if (raw.includes("movie") || raw.includes("电影") || raw.includes("影片")) return "movie";
  if (raw.includes("book") || raw.includes("书籍") || raw === "书") return "book";
  if (raw.includes("music") || raw.includes("音乐") || raw.includes("专辑")) return "music";

  return "mod";
}

/** 生成 `note:` 形式的卡片块（从当前笔记生成时用） */
export function buildNoteCardBlock(notePath: string, type: CardType = "mod"): string {
  return [`\`\`\`card-${type}`, `note: ${notePath}`, "```"].join("\n");
}

/** 生成填好 source / id / 链接的卡片块（从剪贴板链接生成时用） */
export function buildModCardBlock(info: CardLinkInfo): string {
  const lines = ["```card-mod", `source: ${info.source}`, `id: ${info.id}`];
  if (info.title) lines.push(`title: ${info.title}`);
  lines.push(`external_url: ${info.url}`);
  lines.push("```");
  return lines.join("\n");
}
