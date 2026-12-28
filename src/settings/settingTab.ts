import { App, Modal, Notice, PluginSettingTab, Setting } from "obsidian";
import {
  CARD_FIELD_LABELS,
  CARD_TYPE_FIELDS,
  CARD_TYPE_LABELS,
  CARD_TYPE_ORDER,
  CardFieldKey,
  CardType,
  CardViewerSettings,
  ExtraFieldDef,
} from '../types';
import type CardViewerPlugin from '../main';

// 确认对话框Modal类
class ConfirmModal extends Modal {
  private resolve: (value: boolean) => void;
  private title: string;
  private message: string;
  private confirmText: string;
  private cancelText: string;

  constructor(app: App, title: string, message: string, confirmText: string, cancelText: string, resolve: (value: boolean) => void) {
    super(app);
    this.title = title;
    this.message = message;
    this.confirmText = confirmText;
    this.cancelText = cancelText;
    this.resolve = resolve;
  }

  onOpen() {
    const { contentEl, titleEl } = this;
    
    titleEl.setText(this.title);
    contentEl.empty();
    
    // 添加消息文本
    const messageEl = contentEl.createEl('p', {
      cls: 'card-viewer-settings-message'
    });
    messageEl.setText(this.message);
    
    // 添加按钮容器
    const buttonContainer = contentEl.createEl('div', {
      cls: 'card-viewer-settings-button-container'
    });
    
    // 取消按钮
    const cancelButton = buttonContainer.createEl('button');
    cancelButton.setText(this.cancelText);
    cancelButton.onclick = () => {
      this.close();
      this.resolve(false);
    };
    
    // 确认按钮
    const confirmButton = buttonContainer.createEl('button');
    confirmButton.setText(this.confirmText);
    confirmButton.addClass('mod-cta');
    confirmButton.onclick = () => {
      this.close();
      this.resolve(true);
    };
  }

  onClose() {
    const { contentEl } = this;
    contentEl.empty();
  }
}

// 设置面板的临时 UI 状态（不写进 data.json，插件存活期间有效）
let activeType: CardType = CARD_TYPE_ORDER[0];
let searchQuery = '';
const expandedRename = new Set<string>();
const openSections = new Map<string, boolean>();

export class CardViewerSettingTab extends PluginSettingTab {
  plugin: CardViewerPlugin;

  constructor(app: App, plugin: CardViewerPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;
    // 重绘前记住滚动位置，免得改一个字段就跳回顶部
    const scrollTop = containerEl.scrollTop;
    const scroller = containerEl.parentElement;
    const parentScroll = scroller ? scroller.scrollTop : 0;

    containerEl.empty();

    containerEl.createEl('h2', { text: 'Card Viewer 设置' });

    new Setting(containerEl)
      .setName('本地图片路径前缀')
      .setDesc('可选。仅当 Obsidian 解析和原路径查找均失败时，在路径前添加此前缀再次查找。例如填写 site，可将 attachments/cover.jpg 映射到 site/attachments/cover.jpg。')
      .addText(text => text
        .setPlaceholder('例如：site')
        .setValue(this.plugin.settings.localImagePathPrefix)
        .onChange(async (value) => {
          this.plugin.settings.localImagePathPrefix = value.trim().replace(/^\/+|\/+$/g, '');
          await this.plugin.saveSettings();
          this.plugin.app.workspace?.trigger('layout-change');
        }));

    new Setting(containerEl)
      .setName('海报图片 Alt 文本模式')
      .setDesc('选择海报图片的 alt 属性内容模式。选择"空"可以解决部分主题下未加载时的边框问题。')
      .addDropdown(dropdown => dropdown
        .addOption('empty', '空 (empty)')
        .addOption('title', '卡片标题 (title)')
        .setValue(this.plugin.settings.posterAltMode || 'title')
        .onChange(async (value: string) => {
          if (value === "empty" || value === "title") {
            this.plugin.settings.posterAltMode = value;
            await this.plugin.saveSettings();
            new Notice('海报图片 Alt 文本模式已更新，正在重启插件...');
            await this.restartPlugin();
          }
        }));

    new Setting(containerEl)
      .setName('启用 HTML 解析')
      .setDesc('是否启用 HTML 代码块的解析和渲染功能')
      .addToggle(toggle => toggle
        .setValue(this.plugin.settings.enableHtmlParsing)
        .onChange(async (value) => {
          if (!value && this.plugin.settings.enableHtmlParsing) {
            // 禁用时显示确认对话框
            const confirmed = await this.showConfirmDialog(
              '确认禁用 HTML 解析',
              '禁用 HTML 解析功能需要重启插件才能完全生效。\n\n是否确认禁用并立即重启插件？',
              '确认并重启',
              '取消'
            );
            
            if (confirmed) {
              this.plugin.settings.enableHtmlParsing = value;
              this.plugin.settings.requireHtmlPreviewMarker = false;
              await this.plugin.saveSettings();
              new Notice('HTML解析已禁用，正在重启插件...');
              // 重启插件
              await this.restartPlugin();
            } else {
              // 用户取消，恢复开关状态
              toggle.setValue(true);
              return;
            }
          } else {
            // 启用时直接生效
            this.plugin.settings.enableHtmlParsing = value;
            await this.plugin.saveSettings();
            this.plugin.updateHtmlProcessor();
            if (value) {
              new Notice('HTML解析已启用');
            }
            // 刷新设置面板，使依赖项显示/隐藏
            this.display();
          }
        }));

    // 仅当启用 HTML 解析时才显示预览标记控制开关
    if (this.plugin.settings.enableHtmlParsing) {
      new Setting(containerEl)
        .setName('使用预览标记精确控制 HTML 渲染')
        .setDesc('启用后，仅当 ```html 代码块开头包含 <!-- html-preview -->（允许空行/空白）时才渲染；否则保持原始代码显示。')
        .addToggle(toggle => toggle
          .setValue(this.plugin.settings.requireHtmlPreviewMarker)
          .onChange(async (value) => {
            if (value && !this.plugin.settings.requireHtmlPreviewMarker) {
              this.plugin.settings.requireHtmlPreviewMarker = true;
              await this.plugin.saveSettings();
              new Notice('HTML 预览标记控制已启用，正在重启插件...');
              await this.restartPlugin();
            } else if (!value && this.plugin.settings.requireHtmlPreviewMarker) {
              // 禁用预览标记控制可即时生效
              this.plugin.settings.requireHtmlPreviewMarker = false;
              await this.plugin.saveSettings();
              new Notice('已禁用 HTML 预览标记控制');
              await this.restartPlugin();
            }
          })
        );
    }
    // ── 卡片字段显示 ──────────────────────────────────
    containerEl.createEl('h2', { text: '卡片字段显示' });
    containerEl.createEl('p', {
      cls: 'card-viewer-settings-desc',
      text: '开关控制该字段显不显示（关掉的字段完全不渲染，不留空行）；点 ✎ 可以改这个字段的显示名。改动会立刻重绘已打开的笔记。',
    });

    // 搜索框：跨 6 种类型过滤
    const searchWrap = containerEl.createEl('div', { cls: 'card-viewer-settings-search' });
    new Setting(searchWrap)
      .setName('搜索字段')
      .setDesc('输入字段名即可跨类型过滤，例如「作者」「下载量」')
      .addText((text) =>
        text
          .setPlaceholder('搜索字段…')
          .setValue(searchQuery)
          .onChange((value) => {
            searchQuery = value.trim();
            applyMode();
          })
      );

    const resultsEl = containerEl.createEl('div', { cls: 'card-viewer-search-results' });
    const tabsEl = containerEl.createEl('div', { cls: 'card-viewer-type-tabs' });
    const panelEl = containerEl.createEl('div', { cls: 'card-viewer-type-panel' });

    // 类型切换条
    const renderTabs = (): void => {
      tabsEl.empty();
      CARD_TYPE_ORDER.forEach((type) => {
        const hiddenCount = CARD_TYPE_FIELDS[type].filter(
          (field) => !this.getFieldValue(type, field)
        ).length;
        const tab = tabsEl.createEl('button', {
          cls: `card-viewer-type-tab${type === activeType ? ' is-active' : ''}`,
        });
        tab.createSpan({ text: CARD_TYPE_LABELS[type] });
        if (hiddenCount) {
          tab.createSpan({
            cls: 'card-viewer-type-tab-badge',
            text: `-${hiddenCount}`,
          });
        }
        tab.onclick = () => {
          activeType = type;
          renderTabs();
          renderPanel();
        };
      });
    };

    // 当前类型的字段面板
    const renderPanel = (): void => {
      panelEl.empty();
      const type = activeType;
      panelEl.createEl('h3', { text: CARD_TYPE_LABELS[type] });

      CARD_TYPE_FIELDS[type].forEach((field) => {
        this.renderFieldRow(panelEl, type, field, renderTabs);
      });

      // 自定义字段（折叠）
      const extras = this.getExtraFields(type);
      const extraDetails = this.createDetails(
        panelEl,
        `extra:${type}`,
        `自定义字段（${extras.length}）`
      );
      extraDetails.createEl('p', {
        cls: 'card-viewer-settings-desc',
        text: '左边填字段名（代码块里的键，或笔记 frontmatter 的同名键），右边填显示名。',
      });
      extras.forEach((def, index) => {
        new Setting(extraDetails)
          .addText((text) =>
            text
              .setPlaceholder('字段名，如 时长')
              .setValue(def.key)
              .onChange(async (value) => {
                this.updateExtraField(type, index, { key: value.trim() });
                await this.plugin.saveSettings();
              })
          )
          .addText((text) =>
            text
              .setPlaceholder('显示名')
              .setValue(def.label)
              .onChange(async (value) => {
                this.updateExtraField(type, index, { label: value });
                await this.plugin.saveSettings();
              })
          )
          .addButton((btn) =>
            btn
              .setIcon('trash')
              .setTooltip('删除这个字段')
              .onClick(async () => {
                this.removeExtraField(type, index);
                await this.plugin.saveSettings();
                this.display();
              })
          );
      });
      new Setting(extraDetails).addButton((btn) =>
        btn.setButtonText('添加自定义字段').onClick(async () => {
          this.addExtraField(type);
          await this.plugin.saveSettings();
          this.display();
        })
      );

      // 批量操作（折叠）
      const opsDetails = this.createDetails(panelEl, `ops:${type}`, '批量操作');
      new Setting(opsDetails)
        .setDesc('一键开启或关闭该类型的全部字段')
        .addButton((btn) =>
          btn.setButtonText('全选').onClick(async () => {
            CARD_TYPE_FIELDS[type].forEach((f) => this.setFieldValue(type, f, true));
            await this.plugin.saveSettings();
            this.display();
          })
        )
        .addButton((btn) =>
          btn.setButtonText('全不选').onClick(async () => {
            CARD_TYPE_FIELDS[type].forEach((f) => this.setFieldValue(type, f, false));
            await this.plugin.saveSettings();
            this.display();
          })
        );
    };

    // 搜索结果（跨类型）
    const renderResults = (): void => {
      resultsEl.empty();
      const keyword = searchQuery.toLowerCase();
      let hitCount = 0;

      CARD_TYPE_ORDER.forEach((type) => {
        const hits = CARD_TYPE_FIELDS[type].filter((field) => {
          const custom = this.getFieldLabel(type, field).toLowerCase();
          return (
            CARD_FIELD_LABELS[field].toLowerCase().includes(keyword) ||
            custom.includes(keyword) ||
            CARD_TYPE_LABELS[type].toLowerCase().includes(keyword)
          );
        });
        if (!hits.length) return;
        hitCount += hits.length;
        resultsEl.createEl('h4', { text: `${CARD_TYPE_LABELS[type]} · ${hits.length}` });
        hits.forEach((field) => this.renderFieldRow(resultsEl, type, field, renderResults));
      });

      if (!hitCount) {
        resultsEl.createEl('p', {
          cls: 'card-viewer-settings-desc',
          text: `没有匹配「${searchQuery}」的字段`,
        });
      }
    };

    const applyMode = (): void => {
      const searching = searchQuery.length > 0;
      resultsEl.style.display = searching ? '' : 'none';
      tabsEl.style.display = searching ? 'none' : '';
      panelEl.style.display = searching ? 'none' : '';
      if (searching) {
        renderResults();
      } else {
        renderTabs();
        renderPanel();
      }
    };

    applyMode();

    new Setting(containerEl)
      .setName('还是不生效？')
      .setDesc('字段改动已经会即时重绘已打开的笔记；万一卡片还是旧的，点这里重启插件兜底。')
      .addButton((btn) =>
        btn
          .setButtonText('重启插件')
          .setCta()
          .onClick(async () => {
            await this.plugin.saveSettings();
            await this.restartPlugin();
          })
      );

    // 恢复滚动位置
    containerEl.scrollTop = scrollTop;
    if (scroller) scroller.scrollTop = parentScroll;
  }

  /** 设置面板里的一个字段行：开关 + ✎（点开才出现改名输入框） */
  private renderFieldRow(
    container: HTMLElement,
    type: CardType,
    field: CardFieldKey,
    onChange: () => void
  ): void {
    const key = `${type}:${field}`;
    const defaultLabel = CARD_FIELD_LABELS[field];
    const customLabel = this.getFieldLabel(type, field);
    const wrapper = container.createEl('div', { cls: 'card-viewer-field-row' });

    const setting = new Setting(wrapper)
      .setName(customLabel ? `${defaultLabel}（${customLabel}）` : defaultLabel)
      .addToggle((toggle) =>
        toggle.setValue(this.getFieldValue(type, field)).onChange(async (value) => {
          this.setFieldValue(type, field, value);
          await this.plugin.saveSettings();
          onChange();
        })
      )
      .addExtraButton((button) =>
        button
          .setIcon('pencil')
          .setTooltip('改显示名')
          .onClick(() => {
            const show = renameWrap.style.display === 'none';
            renameWrap.style.display = show ? '' : 'none';
            if (show) {
              expandedRename.add(key);
              input.focus();
            } else {
              expandedRename.delete(key);
            }
          })
      );

    const renameWrap = wrapper.createEl('div', { cls: 'card-viewer-field-rename' });
    renameWrap.style.display = expandedRename.has(key) ? '' : 'none';
    const input = renameWrap.createEl('input', {
      cls: 'card-viewer-rename-input',
      attr: { type: 'text', placeholder: `显示名（留空用默认：${defaultLabel}）` },
    });
    input.value = customLabel;
    input.onchange = async () => {
      this.setFieldLabel(type, field, input.value);
      await this.plugin.saveSettings();
      const next = this.getFieldLabel(type, field);
      input.value = next;
      setting.setName(next ? `${defaultLabel}（${next}）` : defaultLabel);
    };
  }

  /** 可折叠分组，展开状态记在内存里（重绘不丢） */
  private createDetails(
    parent: HTMLElement,
    key: string,
    summary: string
  ): HTMLDetailsElement {
    const details = parent.createEl('details', { cls: 'card-viewer-details' });
    details.open = openSections.get(key) ?? false;
    details.ontoggle = () => {
      openSections.set(key, details.open);
    };
    details.createEl('summary', { text: summary });
    return details;
  }

  // 读取内置字段的自定义显示名
  private getFieldLabel(type: CardType, field: CardFieldKey): string {
    return this.plugin.settings.fieldLabels?.[type]?.[field] || '';
  }

  // 写入内置字段的自定义显示名（留空则删除，回落默认名）
  private setFieldLabel(type: CardType, field: CardFieldKey, value: string): void {
    if (!this.plugin.settings.fieldLabels) {
      this.plugin.settings.fieldLabels = {} as CardViewerSettings["fieldLabels"];
    }
    const labels = this.plugin.settings.fieldLabels;
    if (!labels[type]) labels[type] = {};
    const trimmed = value.trim();
    if (trimmed) labels[type][field] = trimmed;
    else delete labels[type][field];
  }

  private getExtraFields(type: CardType): ExtraFieldDef[] {
    const extras = this.plugin.settings.extraFields?.[type];
    return Array.isArray(extras) ? extras : [];
  }

  private addExtraField(type: CardType): void {
    if (!this.plugin.settings.extraFields) {
      this.plugin.settings.extraFields = {} as CardViewerSettings["extraFields"];
    }
    if (!Array.isArray(this.plugin.settings.extraFields[type])) {
      this.plugin.settings.extraFields[type] = [];
    }
    this.plugin.settings.extraFields[type].push({ key: '', label: '' });
  }

  private updateExtraField(
    type: CardType,
    index: number,
    patch: Partial<ExtraFieldDef>
  ): void {
    const extras = this.getExtraFields(type);
    const target = extras[index];
    if (!target) return;
    if (patch.key !== undefined) target.key = patch.key;
    if (patch.label !== undefined) target.label = patch.label;
  }

  private removeExtraField(type: CardType, index: number): void {
    const extras = this.getExtraFields(type);
    if (Array.isArray(extras)) extras.splice(index, 1);
  }

  // 读取某个字段的显示开关（未设置视为显示）
  private getFieldValue(type: CardType, field: CardFieldKey): boolean {
    const value = this.plugin.settings.cardFields?.[type]?.[field];
    return value === undefined ? true : value;
  }

  // 写入某个字段的显示开关
  private setFieldValue(type: CardType, field: CardFieldKey, value: boolean): void {
    if (!this.plugin.settings.cardFields) {
      this.plugin.settings.cardFields = {} as CardViewerSettings["cardFields"];
    }
    const typeSettings = this.plugin.settings.cardFields;
    if (!typeSettings[type]) {
      typeSettings[type] = {};
    }
    typeSettings[type][field] = value;
  }

  // 显示确认对话框
  private async showConfirmDialog(title: string, message: string, confirmText: string, cancelText: string): Promise<boolean> {
    return new Promise((resolve) => {
      const modal = new ConfirmModal(this.app, title, message, confirmText, cancelText, resolve);
      modal.open();
    });
  }

  // 重启插件
  private async restartPlugin(): Promise<void> {
    const pluginId = this.plugin.manifest.id;
    // @ts-ignore - Obsidian internal API
    const plugins = this.app.plugins;
    
    try {
      // 禁用插件
      await plugins.disablePlugin(pluginId);
      // 等待一小段时间确保完全卸载
      await new Promise(resolve => setTimeout(resolve, 100));
      // 重新启用插件
      await plugins.enablePlugin(pluginId);
      
      // 等待插件完全加载后重新打开设置页面
      setTimeout(() => {
        try {
          // 获取重新加载后的插件实例
          const reloadedPlugin = plugins.plugins[pluginId];
          if (reloadedPlugin) {
            // 打开插件设置
            // @ts-ignore - Obsidian internal API
            this.app.setting.open();
            // @ts-ignore - Obsidian internal API
            this.app.setting.openTabById(pluginId);
            new Notice('插件重启完成，设置页面已重新打开');
          } else {
            new Notice('插件重启完成');
          }
        } catch (settingError) {
          console.error('Failed to reopen settings:', settingError);
          new Notice('插件重启完成');
        }
      }, 200);
      
    } catch (error) {
      new Notice('插件重启失败，请手动重启');
      console.error('Plugin restart failed:', error);
    }
  }
}
