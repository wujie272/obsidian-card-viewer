/**
 * 封面 / 海报点击放大：一个固定层，点空白或按 Esc 关闭。
 * 不依赖 Obsidian 的 Modal，渲染层（含测试环境）都能安全调用。
 */
export function openImageLightbox(src: string, title?: string): void {
  if (typeof document === "undefined" || !document.body) return;

  const overlay = document.createElement("div");
  overlay.className = "card-viewer-lightbox";

  const image = document.createElement("img");
  image.className = "card-viewer-lightbox-image";
  image.src = src;
  if (title) image.alt = title;
  image.addEventListener("click", (event) => event.stopPropagation());
  overlay.appendChild(image);

  if (title) {
    const caption = document.createElement("div");
    caption.className = "card-viewer-lightbox-caption";
    caption.textContent = title;
    overlay.appendChild(caption);
  }

  const close = () => {
    overlay.remove();
    document.removeEventListener("keydown", onKeydown);
  };
  const onKeydown = (event: KeyboardEvent) => {
    if (event.key === "Escape") close();
  };

  overlay.addEventListener("click", close);
  document.addEventListener("keydown", onKeydown);
  document.body.appendChild(overlay);
}
