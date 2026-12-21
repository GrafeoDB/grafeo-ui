import "@testing-library/jest-dom/vitest";

// jsdom has no layout: CodeMirror measures text through Range rects, which jsdom leaves out
if (typeof Range !== "undefined" && !Range.prototype.getClientRects) {
  const empty = () => ({ length: 0, item: () => null, [Symbol.iterator]: [][Symbol.iterator] }) as unknown as DOMRectList;
  Range.prototype.getClientRects = empty;
  Range.prototype.getBoundingClientRect = () => new DOMRect(0, 0, 0, 0);
}

// UI SDK's popups and exit animations call browser APIs jsdom lacks: these stubs let a popup render, without the
// native top layer or animations (the end-to-end tests cover those in a browser). The server-rendering test has no DOM
if (typeof HTMLElement !== "undefined") {
  HTMLElement.prototype.showPopover ??= function () {};
  HTMLElement.prototype.hidePopover ??= function () {};
  Element.prototype.getAnimations ??= () => [];
  // A modal dialog asks CSS.supports for its scroll lock, which jsdom's CSS lacks
  if (typeof CSS !== "undefined") CSS.supports ??= () => false;
  document.head.append(Object.assign(document.createElement("style"), { textContent: "[popover] { display: block !important }" }));
}
