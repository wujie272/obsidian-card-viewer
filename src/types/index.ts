export interface CardData {
  type: string;
  title: string;
  id?: string | number;
  release_date?: string;
  region?: string;
  rating?: number;
  runtime?: number;
  genres?: string;
  overview?: string;
  poster?: string;
  author?: string;
  publisher?: string;
  isbn?: string;
  pages?: number;
  album?: string;
  duration?: number;
  url?: string;
  source?: string;
  external_url?: string;

  /* ---- project 卡片（card-project）专用字段 ---- */
  /** GitHub 仓库，形如 owner/name，用于拼接链接与 Releases */
  repo?: string;
  version?: string;
  license?: string;
  platform?: string;
  minAppVersion?: string;
  updated?: string;
  /** emoji 或图片路径 */
  icon?: string;
  /** 数据源（高亮胶囊），逗号 / 竖线分隔 */
  sources?: string;
  /** 普通标签，逗号 / 竖线分隔 */
  tags?: string;
  /** 功能列表，`|` 分隔，支持 `**标题：说明**` 写法 */
  features?: string;
  /** 安装说明，一行文本，可长按全选复制 */
  install?: string;

  /* ---- mod 卡片（card-mod）专用字段，与 mcmod-wiki 笔记字段对齐 ---- */
  /** 英文名 / 别名 */
  titleEn?: string;
  /** 加载器 / 运作方式，如 Forge / Fabric / NeoForge */
  loader?: string;
  /** 运行环境，如客户端 / 服务端 */
  env?: string;
  /** 状态，如活跃 / 停更 */
  status?: string;
  /** 开源情况，如开源 / 闭源 */
  openSource?: string;
  /** 分类，逗号分隔 */
  categories?: string;
  /** 支持的 MC 版本，逗号或空格分隔 */
  versions?: string;
  /** 下载量（直接写已格式化文本，如 1.2万） */
  downloads?: string;
  /** 直接指向一份 mcmod-wiki 生成的笔记，从 frontmatter 补充字段 */
  note?: string;

  /** 电影 / 剧集（豆瓣插件笔记常用字段） ---- */
  director?: string;
  actor?: string;

  /** 代码块里写了但卡片不认识的字段，以及设置里自建的字段 */
  extra?: Record<string, string>;
}

export interface ImageData {
  alt: string;
  src: string;
  title: string;
}

import { MarkdownPostProcessorContext } from 'obsidian';

export interface RenderContext {
  el: HTMLElement;
  ctx: MarkdownPostProcessorContext;
}

export type CardType = 'movie' | 'tv' | 'book' | 'music' | 'project' | 'mod';

export type CardFieldKey =
  | 'rating'
  | 'release_date'
  | 'region'
  | 'runtime'
  | 'genres'
  | 'overview'
  | 'author'
  | 'album'
  | 'duration'
  | 'publisher'
  | 'isbn'
  | 'pages'
  | 'license'
  | 'platform'
  | 'sources'
  | 'tags'
  | 'features'
  | 'install'
  | 'updated'
  | 'loader'
  | 'env'
  | 'status'
  | 'open_source'
  | 'categories'
  | 'versions'
  | 'downloads'
  | 'director'
  | 'actor';

export type CardFieldSettings = Partial<Record<CardFieldKey, boolean>>;
export type CardFieldsSettings = Record<CardType, CardFieldSettings>;

export const CARD_TYPE_ORDER: CardType[] = ['movie', 'tv', 'book', 'music', 'project', 'mod'];

export const CARD_TYPE_LABELS: Record<CardType, string> = {
  movie: '电影 (card-movie)',
  tv: '剧集 (card-tv)',
  book: '书籍 (card-book)',
  music: '音乐 (card-music)',
  project: '项目 (card-project)',
  mod: '模组 (card-mod)',
};

export const CARD_FIELD_LABELS: Record<CardFieldKey, string> = {
  rating: '评分',
  release_date: '日期',
  region: '地区',
  runtime: '时长（分钟）',
  genres: '类型',
  overview: '简介',
  author: '作者',
  album: '专辑',
  duration: '时长（秒）',
  publisher: '出版社',
  isbn: 'ISBN',
  pages: '页数',
  license: '许可证',
  platform: '平台',
  sources: '数据源',
  tags: '标签',
  features: '功能列表',
  install: '安装说明',
  updated: '最后更新',
  loader: '加载器 / 运作方式',
  env: '运行环境',
  status: '状态',
  open_source: '开源情况',
  categories: '分类',
  versions: '支持版本',
  downloads: '下载量',
  director: '导演',
  actor: '主演',
};

/** 每种卡片类型可用的字段列表（顺序即设置面板中的显示顺序） */
export const CARD_TYPE_FIELDS: Record<CardType, CardFieldKey[]> = {
  movie: ['release_date', 'region', 'runtime', 'rating', 'genres', 'director', 'actor', 'overview'],
  tv: ['release_date', 'region', 'runtime', 'rating', 'genres', 'director', 'actor', 'overview'],
  book: ['release_date', 'author', 'publisher', 'isbn', 'pages', 'rating', 'genres', 'overview'],
  music: ['release_date', 'author', 'album', 'duration', 'rating', 'genres', 'overview'],
  project: ['overview', 'sources', 'tags', 'features', 'platform', 'author', 'license', 'updated', 'install'],
  mod: ['overview', 'categories', 'platform', 'loader', 'env', 'versions', 'status', 'open_source', 'author', 'downloads', 'license', 'tags', 'updated'],
};

const allEnabled = (fields: CardFieldKey[]): CardFieldSettings =>
  fields.reduce<CardFieldSettings>((acc, field) => {
    acc[field] = true;
    return acc;
  }, {});

export interface ErrorHandler {
  (error: Error, context?: string): void;
}

export interface CardParser {
  parseCard(type: string, content: string): CardData | null;
}

export interface CardRenderer {
  renderCard(type: string, source: string, el: HTMLElement, ctx: MarkdownPostProcessorContext): Promise<void>;
}

export interface ImgsRenderer {
  renderImgsGrid(source: string, el: HTMLElement, ctx: MarkdownPostProcessorContext): Promise<void>;
}

export interface CardFieldSettingsMap {
  [key: string]: unknown;
}

export interface CardViewerSettings {
  enableHtmlParsing: boolean;
  requireHtmlPreviewMarker: boolean;
  posterAltMode: "empty" | "title";
  localImagePathPrefix: string;
  /** 每种卡片类型要显示的字段，false 表示隐藏，undefined 视为显示 */
  cardFields: CardFieldsSettings;
  /** 每种卡片类型自建的额外字段定义（按顺序渲染） */
  extraFields: Record<CardType, ExtraFieldDef[]>;
  /** 内置字段的显示名覆盖：{ 类型: { 字段: 自定义名称 } } */
  fieldLabels: Record<CardType, Record<string, string>>;
}

export interface ExtraFieldDef {
  /** 卡片代码块里写的字段名，也可以是笔记 frontmatter 里的键 */
  key: string;
  /** 显不显示这个字段的开关 */
  label: string;
}

export const DEFAULT_SETTINGS: CardViewerSettings = {
  enableHtmlParsing: true,
  requireHtmlPreviewMarker: false,
  posterAltMode: "title",
  localImagePathPrefix: "",
  cardFields: {
    movie: allEnabled(CARD_TYPE_FIELDS.movie),
    tv: allEnabled(CARD_TYPE_FIELDS.tv),
    book: allEnabled(CARD_TYPE_FIELDS.book),
    music: allEnabled(CARD_TYPE_FIELDS.music),
    project: allEnabled(CARD_TYPE_FIELDS.project),
    mod: allEnabled(CARD_TYPE_FIELDS.mod),
  },
  extraFields: {
    movie: [],
    tv: [],
    book: [],
    music: [],
    project: [],
    mod: [],
  },
  fieldLabels: {
    movie: {},
    tv: {},
    book: {},
    music: {},
    project: {},
    mod: {},
  },
};
