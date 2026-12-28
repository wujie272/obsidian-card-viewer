import {
  App,
  MarkdownPostProcessorContext,
  requestUrl,
  setIcon,
  Keymap,
} from "obsidian";
import {
  CardData,
  CardFieldKey,
  CardRenderer,
  CardType,
  CardViewerSettings,
} from "../types";
import { cardParser } from "../parsers/cardParser";
import {
  createImagePathProcessor,
  ImagePathProcessor,
} from "../utils/imagePathProcessor";
import { openImageLightbox } from "../ui/imageLightbox";

/** 链接是不是图片（按扩展名判断） */
function isImageLink(link: string): boolean {
  return /\.(png|jpe?g|webp|gif|svg|bmp|avif)(\?.*)?$/i.test(link.trim());
}

/** 解析 markdown 表格的「| 键 | 值 |」两列行 */
function parseInfoTable(content: string): Record<string, string> {
  const rows: Record<string, string> = {};
  for (const line of content.split(/\r?\n/)) {
    const matched = line.match(/^\|\s*([^|]+?)\s*\|\s*([^|]*?)\s*\|\s*$/);
    if (!matched) continue;
    const key = matched[1].trim();
    const value = matched[2].trim();
    if (!key || !value) continue;
    if (/^-{3,}$/.test(key) || /^-{3,}$/.test(value)) continue;
    if (!(key in rows)) rows[key] = value;
  }
  return rows;
}

/** 「## 支持版本」表 → "1.21.x, 1.20.1, ..."（去重，保持首次出现顺序） */
function parseVersionTable(content: string): string {
  const section = content.match(/^##\s*支持版本\s*$([\s\S]*?)(?=^##\s|$(?![\s\S]))/m);
  if (!section) return "";

  const versions: string[] = [];
  for (const line of section[1].split(/\r?\n/)) {
    const matched = line.match(/^\|\s*([^|]+?)\s*\|\s*([^|]+?)\s*\|\s*$/);
    if (!matched) continue;
    const loader = matched[1].trim();
    if (/^-{3,}$/.test(loader) || loader === "加载器") continue;
    matched[2]
      .split(/[、,，]/)
      .map((v) => v.trim())
      .filter((v) => v.length > 0 && !/^-{3,}$/.test(v))
      .forEach((v) => {
        if (!versions.includes(v)) versions.push(v);
      });
  }
  return versions.join(", ");
}

/** 模组来源 → 显示名 / 链接前缀 */
const MOD_SOURCE_LABELS: Record<string, string> = {
  mcmod: "MC百科",
  modrinth: "Modrinth",
  curseforge: "CurseForge",
};

const MOD_SOURCE_BASE: Record<string, string> = {
  mcmod: "https://www.mcmod.cn/class/",
  modrinth: "https://modrinth.com/mod/",
  curseforge: "https://www.curseforge.com/minecraft/mc-mods/",
};

export class CardRendererImpl implements CardRenderer {
  private imagePathProcessor: ImagePathProcessor;
  /** 外链封面 → data URL 的缓存（失败也缓存，并记住原因，避免每次渲染都重试） */
  private externalPosterCache = new Map<string, { dataUrl: string | null; reason?: string }>();

  constructor(private app: App, private getSettings: () => CardViewerSettings) {
    this.imagePathProcessor = createImagePathProcessor(app, getSettings);
  }

  async renderCard(
    type: string,
    source: string,
    el: HTMLElement,
    ctx: MarkdownPostProcessorContext
  ): Promise<void> {
    if (!el || typeof el.createEl !== "function") {
      return;
    }

    const card = cardParser.parseCard(type, source);
    if (!card) {
      el.createEl("div", { text: "Invalid card format" });
      return;
    }

    // `note:` —— 从另一篇笔记的 frontmatter 补字段，所有卡片类型通用
    const filled = await this.fillCardFromNote(card);

    // 项目 / 模组卡片都是一套完全不同的布局，单独走
    if (filled.type === "project") {
      await this.renderProjectCard(el, filled, ctx.sourcePath);
      return;
    }
    if (filled.type === "mod") {
      await this.renderModCard(el, filled, ctx.sourcePath);
      return;
    }

    const cardEl = el.createEl("div", { cls: "card-viewer-card" });
    const cardContent = cardEl.createEl("div", { cls: "card-viewer-content" });
    const posterSection = cardContent.createEl("div", {
      cls: "card-viewer-poster-section",
    });
    const infoSection = cardContent.createEl("div", {
      cls: "card-viewer-info-section",
    });

    // 添加整个卡片的点击事件
    this.addCardClickHandler(cardEl, filled, ctx.sourcePath);

    // 渲染卡片头部
    this.renderCardHeader(infoSection, filled);

    // 渲染评分信息
    this.renderRating(infoSection, filled);

    // 渲染详细信息
    this.renderDetails(infoSection, filled);

    // 渲染海报
    await this.renderPoster(posterSection, filled, ctx.sourcePath);

    // 渲染其他信息
    this.renderAdditionalInfo(infoSection, filled);
  }

  private addCardClickHandler(cardEl: HTMLElement, card: CardData, sourcePath: string): void {
    if (card.id || (card.type === "music" && card.url) || card.external_url) {
      cardEl.addClass("card-viewer-clickable");
      cardEl.addEventListener("click", (e) => {
        // 用户正在划词选中时，点击不应该跳转
        if (this.hasTextSelection()) return;
        e.preventDefault();

        // 优先使用 external_url
        if (card.external_url) {
          // 检查是否包含明确的协议头（如 http://, https://, obsidian://, file:// 等）
          if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(card.external_url)) {
            window.open(card.external_url, "_blank", "noopener");
          } else {
            // 如果是内部链接（如相对路径或 wiki 链接），使用 Obsidian 的打开方式
            // 根据是否按下了 Ctrl/Cmd 等修饰键，决定是在当前页签打开还是新页签打开
            const newLeaf = Keymap.isModEvent(e);
            this.app.workspace.openLinkText(card.external_url, sourcePath, newLeaf);
          }
          return;
        }

        if (card.type === "music" && card.url) {
          window.open(card.url, "_blank", "noopener");
        } else if (card.id) {
          const baseUrl = this.getBaseUrl(card);
          window.open(`${baseUrl}${card.id}`, "_blank", "noopener");
        }
      });
    }
  }

  private getBaseUrl(card: CardData): string {
    // 根据 source 和 type 确定跳转链接
    if (card.source === "douban") {
      if (card.type === "movie" || card.type === "tv") {
        return "https://movie.douban.com/subject/";
      } else if (card.type === "book") {
        return "https://book.douban.com/subject/";
      } else {
        return "https://movie.douban.com/subject/";
      }
    } else {
      // 默认使用 TMDB
      if (card.type === "tv") {
        return "https://www.themoviedb.org/tv/";
      } else if (card.type === "book") {
        return "https://book.douban.com/subject/";
      } else {
        return "https://www.themoviedb.org/movie/";
      }
    }
  }

  private renderCardHeader(infoSection: HTMLElement, card: CardData): void {
    const headerEl = infoSection.createEl("div", { cls: "card-viewer-header" });
    const titleBox = headerEl.createEl("div", { cls: "card-viewer-title-box" });
    titleBox.createEl("h3", {
      text: card.title,
      cls: "card-viewer-title",
    });
    if (card.titleEn) {
      titleBox.createEl("div", {
        text: card.titleEn,
        cls: "card-viewer-title-en",
      });
    }
    const headerRightEl = headerEl.createEl("div", {
      cls: "card-viewer-header-right",
    });
    headerRightEl.createEl("span", {
      text: card.type.toUpperCase(),
      cls: `card-viewer-type card-viewer-type-${card.type}`,
    });
  }

  private renderRating(infoSection: HTMLElement, card: CardData): void {
    if (card.rating && this.isFieldVisible(card, "rating")) {
      const metaEl = infoSection.createEl("div", { cls: "card-viewer-meta" });
      const ratingEl = metaEl.createEl("div", {
        cls: "card-viewer-rating",
      });
      const starsContainer = ratingEl.createEl("div", {
        cls: "card-viewer-stars",
      });

      this.renderStars(starsContainer, card.rating);

      ratingEl.createSpan({
        text: card.rating.toFixed(1),
        cls: "card-viewer-rating-text",
      });
    }
  }

  private renderStars(container: HTMLElement, rating: number): void {
    const starRating = rating / 2; // 转换为5星制
    for (let i = 0; i < 5; i++) {
      const isFull = i < Math.floor(starRating);
      const starEl = container.createEl("span", {
        cls: `card-viewer-star ${isFull ? "full" : "empty"}`,
      });

      // Use Obsidian's setIcon method instead of creating SVG manually
      setIcon(starEl, "star");
    }
  }

  private renderDetails(infoSection: HTMLElement, card: CardData): void {
    const detailsEl = infoSection.createEl("div", {
      cls: "card-viewer-details",
    });

    // 添加发行日期到详细信息中
    if (this.isFieldVisible(card, "release_date")) {
      this.addDetail(detailsEl, this.fieldLabel(card, "release_date", "日期"), card.release_date);
    }

    if (card.type === "music") {
      if (this.isFieldVisible(card, "author")) {
        this.addDetail(detailsEl, this.fieldLabel(card, "author", "作者"), card.author);
      }
      if (this.isFieldVisible(card, "album")) {
        this.addDetail(detailsEl, this.fieldLabel(card, "album", "专辑"), card.album);
      }
      // 将秒钟转换为分钟:秒钟格式
      if (card.duration && this.isFieldVisible(card, "duration")) {
        const minutes = Math.floor(card.duration / 60);
        const seconds = card.duration % 60;
        this.addDetail(
          detailsEl,
          this.fieldLabel(card, "duration", "时长"),
          `${minutes}:${seconds.toString().padStart(2, "0")}`
        );
      }
    } else if (card.type === "book") {
      if (this.isFieldVisible(card, "author")) {
        this.addDetail(detailsEl, this.fieldLabel(card, "author", "作者"), card.author);
      }
      if (card.pages && this.isFieldVisible(card, "pages")) {
        this.addDetail(detailsEl, this.fieldLabel(card, "pages", "页数"), `${card.pages}页`);
      }
      if (this.isFieldVisible(card, "publisher")) {
        this.addDetail(detailsEl, this.fieldLabel(card, "publisher", "出版社"), card.publisher);
      }
      if (this.isFieldVisible(card, "isbn")) {
        this.addDetail(detailsEl, this.fieldLabel(card, "isbn", "ISBN"), card.isbn);
      }
    } else {
      if (this.isFieldVisible(card, "region")) {
        this.addDetail(detailsEl, this.fieldLabel(card, "region", "地区"), card.region);
      }
      if (card.runtime && this.isFieldVisible(card, "runtime"))
        this.addDetail(detailsEl, this.fieldLabel(card, "runtime", "时长"), `${card.runtime}分钟`);
      if (this.isFieldVisible(card, "director")) {
        this.addDetail(detailsEl, this.fieldLabel(card, "director", "导演"), this.limitList(card.director, 3));
      }
      if (this.isFieldVisible(card, "actor")) {
        this.addDetail(detailsEl, this.fieldLabel(card, "actor", "主演"), this.limitList(card.actor, 6));
      }
    }
  }

  /** “，a，b，c” 这种名单裁成前 N 项，多了加“等 X 人” */
  private limitList(value?: string, limit: number = 5): string | undefined {
    if (!value) return undefined;
    const items = value
      .split(/[,，、；;]/)
      .map((item) => item.trim().replace(/^["'“”]+|["'“”]+$/g, ""))
      .filter((item) => item.length > 0);
    if (!items.length) return undefined;
    if (items.length <= limit) return items.join("、");
    return `${items.slice(0, limit).join("、")} 等 ${items.length} 人`;
  }

  /**
   * 外链图片（http/https）直接交给 <img src> 往往加载不出来：
   * 豆瓣图床不认没有 Referer 的请求（返回 418），所以这里用 requestUrl
   * 带上 Referer 抓下来，转成 data URL 再塞给 <img>。
   */
  private async resolvePosterSrc(
    poster: string,
    sourcePath: string
  ): Promise<{ src: string; external?: string; reason?: string }> {
    const src = this.imagePathProcessor.processImagePath(poster, sourcePath);
    const isExternal = /^https?:\/\//i.test(poster);
    if (!isExternal) return { src };

    let cached = this.externalPosterCache.get(poster);
    if (!cached) {
      cached = await this.fetchExternalImage(poster);
      this.externalPosterCache.set(poster, cached);
    }
    return cached.dataUrl
      ? { src: cached.dataUrl, external: poster }
      : { src, external: poster, reason: cached.reason };
  }

  private async fetchExternalImage(
    url: string
  ): Promise<{ dataUrl: string | null; reason?: string }> {
    if (typeof requestUrl !== "function") {
      return { dataUrl: null, reason: "requestUrl 不可用" };
    }
    try {
      const headers: Record<string, string> = {};
      // 豆瓣图床（doubanio.com）没有 Referer 就返回 418；mcmod 图床顺手也带上
      if (/doubanio\.com|douban\.com/i.test(url)) {
        headers["Referer"] = "https://book.douban.com/";
      } else if (/mcmod\.cn/i.test(url)) {
        headers["Referer"] = "https://www.mcmod.cn/";
      }
      const response = await requestUrl({ url, method: "GET", headers, throw: false });
      if (response.status !== 200) {
        return { dataUrl: null, reason: `HTTP ${response.status}` };
      }

      const buffer = response.arrayBuffer;
      if (!buffer || buffer.byteLength === 0) {
        return { dataUrl: null, reason: "响应内容为空" };
      }

      const contentType = String(response.headers?.["content-type"] || "image/jpeg")
        .split(";")[0]
        .trim();
      // 拿回一坨 HTML 时别硬塞成 data:image
      if (!/^image\//i.test(contentType)) {
        return { dataUrl: null, reason: `返回的不是图片（${contentType}）` };
      }

      const bytes = new Uint8Array(buffer);
      let binary = "";
      const chunk = 0x4000;
      for (let i = 0; i < bytes.length; i += chunk) {
        binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
      }
      return { dataUrl: `data:${contentType};base64,${btoa(binary)}` };
    } catch (error) {
      console.warn(`CardViewer: 外链图片获取失败: ${url}`, error);
      return { dataUrl: null, reason: (error as Error)?.message || "请求异常" };
    }
  }

  private async renderPoster(
    posterSection: HTMLElement,
    card: CardData,
    sourcePath: string
  ): Promise<void> {
    if (card.poster) {
      const { src: imageSrc, external, reason } = await this.resolvePosterSrc(
        card.poster,
        sourcePath
      );
      const settings = this.getSettings();
      const altText = settings.posterAltMode === "empty" ? "" : (card.title || "海报图片");

      const posterContainer = posterSection.createEl("div", {
        cls: "card-viewer-poster-container",
      });
      const posterEl = posterContainer.createEl("img", {
        cls: "card-viewer-poster card-viewer-poster-image",
        attr: {
          src: imageSrc,
          alt: altText,
        },
      });

      // 图片加载处理：data URL 解不出来时，先退回原始外链再试一次
      let retriedOriginal = false;
      posterEl.onerror = () => {
        if (external && posterEl.getAttribute("src") !== external && !retriedOriginal) {
          retriedOriginal = true;
          posterEl.setAttribute("src", external);
          return;
        }
        posterEl.addClass("hidden");
        const errorEl = posterContainer.createEl("div", {
          cls: "card-viewer-poster-error",
        });
        errorEl.createEl("div", {
          text: "📷",
          cls: "card-viewer-error-icon",
        });
        errorEl.createEl("div", {
          text: "图片加载失败",
          cls: "card-viewer-error-text",
        });
        if (reason) {
          errorEl.createEl("div", {
            text: reason,
            cls: "card-viewer-error-reason",
          });
        }
        if (external) {
          errorEl.createEl("a", {
            text: "打开原图",
            cls: "card-viewer-error-link",
            attr: { href: external, target: "_blank", rel: "noopener noreferrer" },
          });
        }
      };

      posterEl.onload = () => {
        posterEl.addClass("loaded");
      };

      // 点海报是"看大图"，不跳转（外层卡片点击由 stopPropagation 拦掉）
      posterEl.addClass("card-viewer-poster-zoomable");
      posterEl.onclick = (event: MouseEvent) => {
        event.preventDefault();
        event.stopPropagation();
        const current = (posterEl as HTMLImageElement).src || imageSrc;
        openImageLightbox(current, card.title);
      };
    } else {
      // 没有图片时显示占位符
      const placeholderEl = posterSection.createEl("div", {
        cls: "card-viewer-poster-placeholder",
        text: "暂无图片",
      });
    }
  }

  private renderAdditionalInfo(infoSection: HTMLElement, card: CardData): void {
    const detailsEl = infoSection.querySelector(
      ".card-viewer-details"
    ) as HTMLElement;
    if (!detailsEl) return;

    // 其他详细信息
    if (this.isFieldVisible(card, "genres")) {
      this.addDetail(detailsEl, this.fieldLabel(card, "genres", "类型"), card.genres, "genres");
    }

    // 设置里自建的额外字段
    this.getExtraRows(card).forEach(({ label, value }) => {
      const row = detailsEl.createEl("div", { cls: "card-viewer-detail" });
      row.createEl("span", { text: `${label}: `, cls: "card-viewer-label" });
      row.createSpan({ text: value, cls: "card-viewer-value" });
    });

    // 简介（不显示标题）
    if (card.overview && this.isFieldVisible(card, "overview")) {
      this.renderOverview(detailsEl, card);
    }
  }

  /** 简介默认截 3 行；真的溢出了才给「展开全文 / 收起」，文字始终可划选 */
  private renderOverview(detailsEl: HTMLElement, card: CardData): void {
    const overviewEl = detailsEl.createEl("div", { cls: "card-viewer-overview" });
    const overviewText = overviewEl.createEl("div", {
      cls: "card-viewer-overview-text",
      text: card.overview,
    });

    const toggle = overviewEl.createEl("button", {
      cls: "card-viewer-overview-toggle is-hidden",
      text: "展开全文",
    });

    let expanded = false;
    const isOverflowing = () => {
      const scrollHeight = (overviewText as HTMLElement).scrollHeight;
      const clientHeight = (overviewText as HTMLElement).clientHeight;
      if (typeof scrollHeight !== "number" || typeof clientHeight !== "number") {
        return false;
      }
      return scrollHeight - clientHeight > 4;
    };

    const refresh = () => {
      if (expanded) {
        overviewText.addClass("is-expanded");
        toggle.removeClass("is-hidden");
        toggle.setText("收起");
        return;
      }
      overviewText.removeClass("is-expanded");
      if (isOverflowing()) {
        toggle.removeClass("is-hidden");
        toggle.setText("展开全文");
      } else {
        toggle.addClass("is-hidden");
      }
    };

    toggle.onclick = (event: MouseEvent) => {
      event.preventDefault();
      event.stopPropagation();
      expanded = !expanded;
      refresh();
    };

    refresh();
    // 字体/宽度可能稍后才定下来，下一帧再量一次
    const raf = (globalThis as { requestAnimationFrame?: (cb: () => void) => void })
      .requestAnimationFrame;
    if (typeof raf === "function") raf(() => refresh());
  }

  /* ---------------------------- project 卡片 ---------------------------- */

  private async renderProjectCard(el: HTMLElement, card: CardData, sourcePath: string): Promise<void> {
    const root = el.createEl("div", { cls: "card-viewer-card cv-proj" });
    const url = this.getProjectUrl(card);

    if (url) {
      root.addClass("card-viewer-clickable");
      root.addEventListener("click", (e) => {
        // 划词时不跳转
        if (this.hasTextSelection()) return;
        const target = e.target as HTMLElement | null;
        // 按钮/链接自己的点击不拦，否则会一次开两个页签
        if (target && typeof target.closest === "function" && target.closest("a")) return;
        e.preventDefault();
        window.open(url, "_blank", "noopener");
      });
    }

    // 头部：图标 + 标题/副标题 + 许可证徽章
    const head = root.createEl("div", { cls: "cv-proj-head" });
    await this.renderProjectIcon(
      head.createEl("div", { cls: "cv-proj-logo" }),
      card,
      sourcePath
    );

    const titleBox = head.createEl("div", { cls: "cv-proj-titlebox" });
    titleBox.createEl("div", { cls: "cv-proj-title", text: card.title });

    const subParts: string[] = [];
    if (card.repo) subParts.push(card.repo);
    if (card.version) {
      subParts.push(/^v/i.test(card.version) ? card.version : `v${card.version}`);
    }
    if (card.author && this.isFieldVisible(card, "author")) {
      subParts.push(`by ${card.author}`);
    }
    if (subParts.length) {
      titleBox.createEl("div", { cls: "cv-proj-sub", text: subParts.join(" · ") });
    }

    if (card.license && this.isFieldVisible(card, "license")) {
      head.createEl("span", { cls: "cv-proj-badge", text: card.license });
    }

    if (card.overview && this.isFieldVisible(card, "overview")) {
      root.createEl("p", { cls: "cv-proj-desc", text: card.overview });
    }

    // 胶囊：数据源（高亮）+ 标签 + 平台/适配版本
    const chips = root.createEl("div", { cls: "cv-proj-chips" });
    let chipCount = 0;
    const addChip = (text: string, key: boolean = false) => {
      chips.createEl("span", {
        cls: `cv-proj-chip${key ? " is-key" : ""}`,
        text,
      });
      chipCount++;
    };

    if (card.sources && this.isFieldVisible(card, "sources")) {
      this.splitList(card.sources).forEach((item) => addChip(item, true));
    }
    if (card.tags && this.isFieldVisible(card, "tags")) {
      this.splitList(card.tags).forEach((item) => addChip(item));
    }
    if (this.isFieldVisible(card, "platform")) {
      if (card.platform) addChip(card.platform);
      if (card.minAppVersion) addChip(`Obsidian ≥ ${card.minAppVersion}`);
    }
    if (!chipCount) chips.addClass("is-empty");

    // 功能列表
    if (card.features && this.isFieldVisible(card, "features")) {
      const list = root.createEl("ul", { cls: "cv-proj-list" });
      this.splitFeatures(card.features).forEach((item) => {
        const li = list.createEl("li");
        const matched = item.match(/^([^：:]{1,24})[：:]\s*(.+)$/);
        if (matched) {
          li.createEl("b", { text: matched[1] });
          li.createSpan({ cls: "cv-proj-feat-text", text: `：${matched[2]}` });
        } else {
          li.createSpan({ cls: "cv-proj-feat-text", text: item });
        }
      });
    }

    // 底部：按钮 + 更新时间
    const foot = root.createEl("div", { cls: "cv-proj-foot" });
    if (url) {
      foot.createEl("a", {
        cls: "cv-proj-btn",
        text: "GitHub ↗",
        attr: { href: url, target: "_blank", rel: "noopener noreferrer" },
      });
    }
    if (card.repo) {
      foot.createEl("a", {
        cls: "cv-proj-btn is-ghost",
        text: "Releases",
        attr: {
          href: `https://github.com/${card.repo}/releases`,
          target: "_blank",
          rel: "noopener noreferrer",
        },
      });
    }
    if (card.updated && this.isFieldVisible(card, "updated")) {
      foot.createEl("span", { cls: "cv-proj-meta", text: `最后更新 ${card.updated}` });
    }

    if (card.install && this.isFieldVisible(card, "install")) {
      root.createEl("code", { cls: "cv-proj-code", text: card.install });
    }

    const extraRows = this.getExtraRows(card);
    if (extraRows.length) {
      const box = root.createEl("div", { cls: "cv-proj-extra" });
      extraRows.forEach(({ label, value }) => {
        const row = box.createEl("div", { cls: "cv-proj-extra-row" });
        row.createEl("span", { cls: "cv-proj-extra-k", text: label });
        row.createEl("span", { cls: "cv-proj-extra-v", text: value });
      });
    }
  }

  private getProjectUrl(card: CardData): string | undefined {
    if (card.external_url) return card.external_url;
    if (card.repo) return `https://github.com/${card.repo}`;
    return card.url;
  }

  private splitList(value: string): string[] {
    return value
      .split(/[,，|｜]/)
      .map((item) => item.trim())
      .filter((item) => item.length > 0);
  }

  /** 比 splitList 多拆「/」「、」，用于加载器、运行环境、MC 版本这种并列值 */
  private splitTokens(value: string): string[] {
    return value
      .split(/[,，|｜/、]/)
      .map((item) => item.trim())
      .filter((item) => item.length > 0);
  }

  private splitFeatures(value: string): string[] {
    return value
      .split(/[|｜\n]/)
      .map((item) => item.trim())
      .filter((item) => item.length > 0);
  }

  private async renderProjectIcon(
    container: HTMLElement,
    card: CardData,
    sourcePath: string
  ): Promise<void> {
    const icon = (card.icon || "").trim();
    const looksLikeImage =
      /\.(png|jpe?g|webp|gif|svg)(\?.*)?$/i.test(icon) ||
      /^(https?:|attachments\/|\.{0,2}\/)/.test(icon);
    const fallback = (Array.from((card.title || "?").trim())[0] || "?").toUpperCase();

    if (icon && looksLikeImage) {
      const { src } = await this.resolvePosterSrc(icon, sourcePath);
      const img = container.createEl("img", {
        cls: "cv-proj-logo-img",
        attr: { src, alt: "" },
      });
      img.onerror = () => {
        img.addClass("is-hidden");
        container.createSpan({ cls: "cv-proj-logo-text", text: fallback });
      };
      return;
    }

    container.createSpan({ cls: "cv-proj-logo-text", text: icon || fallback });
  }

  /* ------------------- note: 从笔记 frontmatter 补字段 ------------------- */

  /**
   * `note: 路径.md` —— 读该笔记的 frontmatter，把卡片里没写的字段补上。
   * 兼容 mcmod-wiki 笔记（来源 / mcmod / modrinth / 平台 / 运作方式 / 状态 / 标签）
   * 和豆瓣插件笔记（doubanId / score / cover / genre / datePublished / country /
   * director / actor / time / desc）。代码块里显式写的字段优先。
   */
  private async fillCardFromNote(card: CardData): Promise<CardData> {
    if (!card.note) return card;

    let file: unknown;
    let frontmatter: Record<string, unknown> | undefined;
    let embeds: Array<{ link?: string } | undefined> = [];
    try {
      file = this.app.vault.getAbstractFileByPath(card.note);
      if (file) {
        const cache = this.app.metadataCache.getFileCache(file as any);
        frontmatter = cache?.frontmatter as Record<string, unknown> | undefined;
        embeds = cache?.embeds ?? [];
      }
    } catch (error) {
      console.warn(`CardViewer: 读取笔记 frontmatter 失败: ${card.note}`, error);
    }
    if (!frontmatter && !embeds.length) return card;

    const filled: CardData = { ...card };
    const store = filled as unknown as Record<string, unknown>;

    const text = (value: unknown): string | undefined => {
      if (value === undefined || value === null) return undefined;
      const str = Array.isArray(value) ? value.join(", ") : String(value);
      return str.trim() ? str.trim() : undefined;
    };
    // 多行简介压成一行，否则卡片里会被换行撑开
    const flat = (value: unknown): string | undefined =>
      text(value)?.replace(/\s+/g, " ");
    const num = (value: unknown): number | undefined => {
      const str = text(value);
      if (!str) return undefined;
      const parsed = parseFloat(str.replace(/[^\d.\-]/g, ""));
      return Number.isFinite(parsed) ? parsed : undefined;
    };
    const fillStr = (key: keyof CardData, value?: string) => {
      if (!value) return;
      const current = store[key];
      if (current === undefined || current === null || current === "") store[key] = value;
    };
    const fillNum = (key: keyof CardData, value?: number) => {
      if (value === undefined) return;
      const current = store[key];
      if (current === undefined || current === null) store[key] = value;
    };

    const fm: Record<string, unknown> = frontmatter ?? {};

    // 没写 title 时解析器会给个「未命名」占位，这里当成空，让 frontmatter 补上
    if ((!filled.title || filled.title === "未命名") && text(fm.title)) {
      filled.title = String(fm.title);
    }

    // 豆瓣 / 通用字段
    const alias = Array.isArray(fm.aliases)
      ? fm.aliases[0]
      : fm.aliases;
    fillStr("titleEn", text(fm.originalTitle) || text(alias));
    fillStr(
      "poster",
      text(fm.cover) || text(fm.image) || text(fm.Cover)
    );
    fillStr("release_date", text(fm.datePublished) || text(fm.publishyear));
    fillStr("genres", text(fm.genre) || text(fm.genres));
    fillStr("overview", flat(fm.desc) || flat(fm.overview));
    fillStr("region", text(fm.country));
    fillStr("director", text(fm.director));
    fillStr("actor", text(fm.actor));
    fillStr("publisher", text(fm.publisher));
    fillStr("isbn", text(fm.isbn));
    fillStr("author", text(fm.author) || text(fm.authors));
    fillStr("album", text(fm.album));
    fillNum("rating", num(fm.score) ?? num(fm.rating));
    fillNum("runtime", num(fm.time));
    fillNum("pages", num(fm.pages));

    // mcmod-wiki 笔记字段（中文键优先，其他模板/旧笔记用英文键兜底）
    fillStr("platform", text(fm["平台"]) || text(fm.platform));
    fillStr("loader", text(fm["运作方式"]) || text(fm["加载器"]) || text(fm.loader));
    fillStr("status", text(fm["状态"]) || text(fm.status));
    fillStr(
      "categories",
      text(fm.categories) || text(fm["类型"]) || text(fm.type)
    );
    fillStr("tags", text(fm["标签"]) || text(fm.tags));

    // 开源情况：不同模板写成 open_source / openSource / 开源情况
    const openSource =
      text(fm.open_source) || text(fm.openSource) || text(fm["开源情况"]);
    if (openSource) {
      fillStr("openSource", openSource);
      (filled as unknown as Record<string, unknown>).open_source = openSource;
    }

    fillStr(
      "external_url",
      text(fm.url) ||
        text(fm.douban_url) ||
        text(fm.mcmod) ||
        text(fm.modrinth) ||
        // 有些模板把整条链接写在 source 里
        (text(fm.source)?.startsWith("http") ? text(fm.source) : undefined)
    );

    if (!filled.source) {
      const label = (text(fm["来源"]) || text(fm["站点"]) || "").toLowerCase();
      if (label.includes("modrinth")) filled.source = "modrinth";
      else if (label.includes("curse")) filled.source = "curseforge";
      else if (fm.mcmod || label.includes("百科") || label.includes("mcmod")) {
        filled.source = "mcmod";
      } else if (fm.modrinth) filled.source = "modrinth";
    }

    if (!filled.id) {
      const doubanId = text(fm.doubanId);
      if (doubanId) {
        filled.id = doubanId;
      } else if (filled.external_url) {
        const matched = filled.external_url.match(
          /(?:class|mod|modpacks?|plugin|subject)\/([^/?#]+)/
        );
        if (matched) filled.id = matched[1].replace(/\.html?$/i, "");
      }
    }

    // 自定义字段：代码块里没写，就去 frontmatter 找同名键
    const extraDefs = this.getSettings().extraFields?.[card.type as CardType] ?? [];
    if (extraDefs.length) {
      const extra = { ...(filled.extra ?? {}) };
      extraDefs.forEach((def) => {
        const key = (def?.key || "").trim();
        if (!key || extra[key]) return;
        const value = flat(fm[key]);
        if (value) extra[key] = value;
      });
      filled.extra = extra;
    }

    // 封面：mcmod-wiki 的封面在正文里（![cover](...)），frontmatter 里没有
    if (!filled.poster) {
      const cover = embeds
        .map((embed) => embed?.link)
        .find((link): link is string => typeof link === "string" && isImageLink(link));
      if (cover) filled.poster = cover;
    }

    // 正文表格：mcmod-wiki 把 作者 / 分类 / 运行环境 / 支持版本 写在「基本信息」「支持版本」表里
    if (file && typeof this.app.vault.cachedRead === "function") {
      try {
        const content = await this.app.vault.cachedRead(file as any);
        if (content) {
          const info = parseInfoTable(content);
          const tableCategories = text(info["分类"]);
          if (tableCategories) filled.categories = tableCategories;
          fillStr("author", text(info["作者"]));
          fillStr("env", text(info["运行环境"]));
          fillStr("platform", text(info["支持平台"]) || text(info["平台"]));
          fillStr("loader", text(info["运作方式"]));
          fillStr("status", text(info["状态"]));
          fillStr("tags", text(info["标签"]));
          fillStr("versions", parseVersionTable(content) || undefined);
        }
      } catch (error) {
        console.warn(`CardViewer: 读取笔记正文失败: ${card.note}`, error);
      }
    }

    // versions 兜底：有些笔记直接写 frontmatter
    //   versions: "Forge：1.20.1 / 1.19.2；Fabric：1.21"
    if (!filled.versions) {
      const rawVersions = text(fm.versions);
      if (rawVersions) {
        const picked: string[] = [];
        rawVersions.split(/[；;]/).forEach((segment) => {
          const tail = segment.split(/[：:]/).pop() || "";
          tail.split("/").forEach((item) => {
            const value = item.trim();
            if (value && !picked.includes(value)) picked.push(value);
          });
        });
        if (picked.length) filled.versions = picked.join(", ");
      }
    }

    return filled;
  }

  private getModUrl(card: CardData): string | undefined {
    if (card.external_url) return card.external_url;
    if (card.source && card.id) {
      const base = MOD_SOURCE_BASE[card.source];
      if (base) {
        const suffix = card.source === "mcmod" ? ".html" : "";
        return `${base}${card.id}${suffix}`;
      }
    }
    if (card.repo) return `https://github.com/${card.repo}`;
    return card.url;
  }

  private async renderModCard(el: HTMLElement, card: CardData, sourcePath: string): Promise<void> {
    const root = el.createEl("div", { cls: "card-viewer-card cv-mod" });
    const url = this.getModUrl(card);
    const sourceLabel = card.source ? MOD_SOURCE_LABELS[card.source] || card.source : undefined;

    if (url) {
      root.addClass("card-viewer-clickable");
      root.addEventListener("click", (e) => {
        if (this.hasTextSelection()) return;
        const target = e.target as HTMLElement | null;
        if (target && typeof target.closest === "function" && target.closest("a")) return;
        e.preventDefault();
        window.open(url, "_blank", "noopener");
      });
    }

    // 顶部：封面 + 名称 / 英文名 / 胶囊
    const top = root.createEl("div", { cls: "cv-mod-top" });
    await this.renderModCover(top.createEl("div", { cls: "cv-mod-cover" }), card, sourcePath);

    const head = top.createEl("div", { cls: "cv-mod-head" });
    head.createEl("div", { cls: "cv-mod-title", text: card.title });
    if (card.titleEn) {
      head.createEl("div", { cls: "cv-mod-title-en", text: card.titleEn });
    }

    const chips = head.createEl("div", { cls: "cv-mod-chips" });
    let chipCount = 0;
    const addChip = (text: string, key: boolean = false) => {
      chips.createEl("span", {
        cls: `cv-mod-chip${key ? " is-key" : ""}`,
        text,
      });
      chipCount++;
    };
    if (sourceLabel) addChip(sourceLabel, true);
    if (card.platform && this.isFieldVisible(card, "platform")) addChip(card.platform);
    if (card.env && this.isFieldVisible(card, "env")) {
      this.splitTokens(card.env).forEach((item) => addChip(item));
    }
    if (card.status && this.isFieldVisible(card, "status")) addChip(card.status);
    if (!chipCount) chips.addClass("is-empty");

    // 加载器（放在 MC 版本上面）
    if (card.loader && this.isFieldVisible(card, "loader")) {
      const loaderRow = root.createEl("div", { cls: "cv-mod-loaders" });
      loaderRow.createEl("span", {
        cls: "cv-mod-loaders-label",
        text: this.fieldLabel(card, "loader", "加载器"),
      });
      const box = loaderRow.createEl("div", { cls: "cv-mod-loaders-list" });
      this.splitTokens(card.loader).forEach((item) => {
        box.createEl("span", { cls: "cv-mod-loader", text: item });
      });
    }

    // 支持的 MC 版本
    if (card.versions && this.isFieldVisible(card, "versions")) {
      const versionRow = root.createEl("div", { cls: "cv-mod-versions" });
      versionRow.createEl("span", { cls: "cv-mod-versions-label", text: "MC 版本" });
      const box = versionRow.createEl("div", { cls: "cv-mod-versions-list" });
      this.splitTokens(card.versions.replace(/\s+(?=\d)/g, ",")).forEach((version) => {
        box.createEl("span", { cls: "cv-mod-version", text: version });
      });
    }

    // 信息网格
    const grid = root.createEl("div", { cls: "cv-mod-grid" });
    const addRow = (label: string, value?: string, field?: CardFieldKey) => {
      if (!value) return;
      if (field && !this.isFieldVisible(card, field)) return;
      const row = grid.createEl("div", { cls: "cv-mod-row" });
      row.createEl("span", { cls: "cv-mod-k", text: label });
      row.createEl("span", { cls: "cv-mod-v", text: value });
    };

    addRow(this.fieldLabel(card, "categories", "分类"), card.categories, "categories");
    addRow(this.fieldLabel(card, "author", "作者"), this.limitList(card.author, 4), "author");
    addRow(this.fieldLabel(card, "open_source", "开源"), card.openSource, "open_source");
    addRow(this.fieldLabel(card, "downloads", "下载量"), card.downloads, "downloads");
    addRow(this.fieldLabel(card, "license", "许可"), card.license, "license");
    addRow(this.fieldLabel(card, "tags", "标签"), card.tags, "tags");
    addRow(this.fieldLabel(card, "updated", "更新"), card.updated, "updated");
    this.getExtraRows(card).forEach(({ label, value }) => addRow(label, value));
    if (!grid.children.length) grid.addClass("is-empty");

    if (card.overview && this.isFieldVisible(card, "overview")) {
      root.createEl("p", { cls: "cv-mod-desc", text: card.overview });
    }

    // 底部不再放来源按钮（整张卡片本身就是链接，点击即跳转），只留 ID
    if (card.id) {
      const foot = root.createEl("div", { cls: "cv-mod-foot" });
      foot.createEl("span", { cls: "cv-mod-id", text: `ID ${card.id}` });
    }
  }

  private async renderModCover(
    container: HTMLElement,
    card: CardData,
    sourcePath: string
  ): Promise<void> {
    if (card.poster) {
      const { src, external, reason } = await this.resolvePosterSrc(
        card.poster,
        sourcePath
      );
      const img = container.createEl("img", {
        cls: "cv-mod-cover-img",
        attr: { src, alt: card.title || "" },
      });
      img.addClass("cv-mod-cover-zoomable");
      img.onclick = (event: MouseEvent) => {
        event.preventDefault();
        event.stopPropagation();
        const current = (img as HTMLImageElement).src || src;
        openImageLightbox(current, card.title);
      };

      let retriedOriginal = false;
      img.onerror = () => {
        if (external && img.getAttribute("src") !== external && !retriedOriginal) {
          retriedOriginal = true;
          img.setAttribute("src", external);
          return;
        }
        img.addClass("is-hidden");
        container.createEl("span", {
          cls: "cv-mod-cover-text",
          text: (Array.from(card.title || "?")[0] || "?").toUpperCase(),
        });
        if (reason) {
          container.createEl("div", {
            cls: "cv-mod-cover-reason",
            text: reason,
          });
        }
      };
      return;
    }
    container.createEl("span", {
      cls: "cv-mod-cover-text",
      text: (Array.from(card.title || "?")[0] || "?").toUpperCase(),
    });
  }

  /**
   * 判断字段在当前卡片类型下是否允许显示。
   * 未配置（旧版 data.json / 新字段）一律视为显示，保证向后兼容。
   */
  /** 用户当前是否选中了文字（划词复制时点击卡片不应该跳转） */
  private hasTextSelection(): boolean {
    try {
      if (typeof window === "undefined" || typeof window.getSelection !== "function") {
        return false;
      }
      const selection = window.getSelection();
      return !!selection && selection.toString().trim().length > 0;
    } catch {
      return false;
    }
  }

  /** 内置字段的显示名，可在设置里改名 */
  private fieldLabel(card: CardData, field: CardFieldKey, fallback: string): string {
    const custom = this.getSettings().fieldLabels?.[card.type as CardType]?.[field];
    return custom && custom.trim() ? custom.trim() : fallback;
  }

  /** 设置里自建的额外字段 → 渲染行 */
  private getExtraRows(card: CardData): Array<{ label: string; value: string }> {
    const defs = this.getSettings().extraFields?.[card.type as CardType] ?? [];
    const rows: Array<{ label: string; value: string }> = [];
    defs.forEach((def) => {
      const key = (def?.key || "").trim();
      if (!key) return;
      const value = card.extra?.[key];
      if (!value) return;
      rows.push({ label: (def.label || key).trim() || key, value: String(value) });
    });
    return rows;
  }

  private isFieldVisible(card: CardData, field: CardFieldKey): boolean {
    const config = this.getSettings().cardFields?.[card.type as CardType];
    const value = config?.[field];
    return value === undefined ? true : value;
  }

  private addDetail(
    detailsEl: HTMLElement,
    label: string,
    value?: string | number,
    className: string = ""
  ): void {
    if (value) {
      const detailEl = detailsEl.createEl("div", {
        cls: `card-viewer-detail ${className}`,
      });
      detailEl.createEl("span", {
        text: `${label}: `,
        cls: "card-viewer-label",
      });

      if (className === "genres") {
        // 为genres创建标签
        const genresContainer = detailEl.createEl("div", {
          cls: "card-viewer-genres-container",
        });
        const genres = value
          .toString()
          .split(/[,，]/)
          .map((g) => g.trim())
          .filter((g) => g);
        genres.forEach((genre) => {
          if (genre) {
            genresContainer.createEl("span", {
              text: genre,
              cls: "card-viewer-genre-tag",
            });
          }
        });
      } else {
        detailEl.createSpan({
          text: value.toString(),
          cls: "card-viewer-value",
        });
      }
    }
  }
}

export const createCardRenderer = (app: App, getSettings: () => CardViewerSettings): CardRenderer => {
  return new CardRendererImpl(app, getSettings);
};
