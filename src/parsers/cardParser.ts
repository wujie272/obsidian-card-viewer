import { CardData, CardParser } from '../types';
import { extractUrlFromMarkdown } from '../utils/urlExtractor';

/** 卡片认识的字段（其余一律归到 extra，供设置里的自定义字段使用） */
const KNOWN_FIELDS = new Set([
  "title", "id", "release_date", "region", "rating", "runtime", "genres", "overview",
  "poster", "cover", "author", "publisher", "isbn", "pages", "album", "duration",
  "url", "source", "external_url", "repo", "version", "license", "platform",
  "minAppVersion", "min_app_version", "updated", "icon", "sources", "tags",
  "features", "feature", "install", "title_en", "titleEn", "english",
  "loader", "loaders", "env", "status", "open_source", "openSource",
  "categories", "versions", "downloads", "note", "director", "actor", "actors",
  "导演", "主演",
]);

export class CardParserImpl implements CardParser {
  parseCard(type: string, content: string): CardData | null {
    const lines = content.split("\n");

    const parseField = (field: string): string | undefined => {
      // 逐行查找匹配的字段
      for (const line of lines) {
        const match = line.match(new RegExp(`^${field}:\\s*(.*)$`));
        if (match) {
          const value = match[1].trim();
          return value.length > 0 ? value : undefined;
        }
      }
      return undefined;
    };

    const parseUrlField = (field: string): string | undefined => {
      const value = parseField(field);
      return value ? extractUrlFromMarkdown(value) : undefined;
    };

    const parseNumber = (field: string): number | undefined => {
      const value = parseField(field);
      return value ? parseFloat(value) : undefined;
    };

    // 收集一个字段重复出现的多行（如多行 feature: xxx）
    const collectRepeated = (field: string): string[] => {
      const values: string[] = [];
      for (const line of lines) {
        const match = line.match(new RegExp(`^${field}:\\s*(.*)$`));
        if (match && match[1].trim()) values.push(match[1].trim());
      }
      return values;
    };

    // 检查是否有直接包含的图片格式作为海报
    const findImplicitPoster = (): string | undefined => {
      for (const line of lines) {
        const trimmed = line.trim();
        if (trimmed.match(/^!\[\[([^\]|]+)(?:\|[^\]]*)?\]\]$/) || 
            trimmed.match(/^!\[[^\]]*\]\(([^)]+)\)$/)) {
          return extractUrlFromMarkdown(trimmed);
        }
      }
      return undefined;
    };

    const title = parseField("title");

    // 卡片不认识的字段原样收进 extra（配合设置里的「自定义字段」渲染）
    const extra: Record<string, string> = {};
    for (const line of lines) {
      const matched = line.match(/^([^\s:：][^:：]*?)\s*[:：]\s*(.+)$/);
      if (!matched) continue;
      const key = matched[1].trim();
      const value = matched[2].trim();
      if (!key || !value || KNOWN_FIELDS.has(key)) continue;
      if (key in extra) continue;
      extra[key] = value;
    }

    
    // 通用卡片对象，包含所有可能的字段
    return {
      type: type || "unknown",
      title: title || "未命名", // 为空 title 提供默认值
      id: parseField("id") || parseNumber("id"),
      release_date: parseField("release_date"),
      region: parseField("region"),
      rating: parseNumber("rating"),
      runtime: parseNumber("runtime"),
      genres: parseField("genres"),
      overview: parseField("overview"),
      poster: parseUrlField("poster") || parseUrlField("cover") || findImplicitPoster(),
      author: parseField("author"),
      publisher: parseField("publisher"),
      isbn: parseField("isbn"),
      pages: parseNumber("pages"),
      album: parseField("album"),
      duration: parseNumber("duration"),
      url: parseUrlField("url"),
      source: parseField("source"),
      external_url: parseUrlField("external_url"),
      repo: parseField("repo"),
      version: parseField("version"),
      license: parseField("license"),
      platform: parseField("platform"),
      minAppVersion: parseField("minAppVersion") || parseField("min_app_version"),
      updated: parseField("updated"),
      icon: parseField("icon"),
      sources: parseField("sources"),
      tags: parseField("tags"),
      features:
        parseField("features") || collectRepeated("feature").join(" | ") || undefined,
      install: parseField("install"),
      titleEn: parseField("title_en") || parseField("titleEn") || parseField("english"),
      loader: parseField("loader") || parseField("loaders"),
      env: parseField("env"),
      status: parseField("status"),
      openSource: parseField("open_source") || parseField("openSource"),
      categories: parseField("categories"),
      versions: parseField("versions"),
      downloads: parseField("downloads"),
      note: parseField("note"),
      director: parseField("director") || parseField("导演"),
      actor: parseField("actor") || parseField("actors") || parseField("主演"),
      extra,
    };
  }
}

export const cardParser = new CardParserImpl();