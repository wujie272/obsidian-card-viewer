import { App, Modal } from "obsidian";

/** 剪贴板读不到东西时的兜底：让用户手动粘一个链接 */
export class LinkInputModal extends Modal {
  private onSubmit: (value: string) => void;

  constructor(app: App, onSubmit: (value: string) => void) {
    super(app);
    this.onSubmit = onSubmit;
  }

  onOpen(): void {
    const { contentEl, titleEl } = this;
    contentEl.empty();
    titleEl.setText("粘贴条目链接");

    contentEl.createEl("p", {
      text: "支持 MC百科（/class/、/item/）、Modrinth、CurseForge 的条目页链接。",
    });

    const input = contentEl.createEl("input", {
      cls: "card-viewer-link-input",
      attr: { type: "text", placeholder: "https://www.mcmod.cn/class/2021.html" },
    });

    const submit = () => {
      const value = input.value.trim();
      this.close();
      if (value) this.onSubmit(value);
    };

    input.addEventListener("keydown", (event: KeyboardEvent) => {
      if (event.key === "Enter") {
        event.preventDefault();
        submit();
      }
    });

    const button = contentEl.createEl("button", {
      cls: "mod-cta",
      text: "生成卡片",
    });
    button.addEventListener("click", submit);

    setTimeout(() => input.focus(), 0);
  }

  onClose(): void {
    this.contentEl.empty();
  }
}
