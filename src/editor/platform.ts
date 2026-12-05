/** What the platform check reads: the modern hint first, then the deprecated `platform`, then the user agent. */
export interface PlatformHints {
  userAgentData?: { platform?: string };
  platform?: string;
  userAgent?: string;
}

/** Whether Run's shortcut hint shows ⌘ (macOS, iOS, iPadOS) instead of Ctrl. */
export function isApple(nav: PlatformHints | undefined): boolean {
  if (!nav) return false;
  const hint = nav.userAgentData?.platform || nav.platform || nav.userAgent || "";
  return /mac|iphone|ipad|ios/i.test(hint);
}
