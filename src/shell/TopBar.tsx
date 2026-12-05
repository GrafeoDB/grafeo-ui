import type { ReactNode } from "react";
import markDark from "../marks/grafeo-mark-32-dark.svg?no-inline";
import markLight from "../marks/grafeo-mark-32-light.svg?no-inline";
import { useTheme } from "../theme/ThemeProvider.js";
import { ThemeSwitch } from "../theme/ThemeSwitch.js";
import { useShell } from "./context.js";

export interface TopBarProps {
  appName: string;
  /** Shown after the name as a mono chip. */
  version?: string;
  /** Makes the Grafeo mark and the app name a link, such as home (`"/"`); named by the app. Without it they are plain. */
  href?: string;
  /** The query tabs, usually QueryTabs. */
  tabs?: ReactNode;
  /** The help button (keyboard shortcuts), filled by the host. */
  help?: ReactNode;
  /** More buttons on the right, before the theme switch. */
  actions?: ReactNode;
}

function MenuIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true" focusable="false">
      <path d="M2.5 4h11M2.5 8h11M2.5 12h11" />
    </svg>
  );
}

/**
 * The 44px bar across the top: the Grafeo mark for the current theme, the app name and version, the query tabs, then
 * help, the host's actions and the theme switch on the right. Inside an AppShell with a sidebar it also carries the
 * button that opens the sidebar drawer on narrow screens.
 */
export function TopBar({ appName, version, href, tabs, help, actions }: TopBarProps) {
  const { theme } = useTheme();
  const shell = useShell();
  const brand = (
    <>
      <img className="gu-topbar-mark" src={theme === "dark" ? markDark : markLight} alt="" width={22} height={22} />
      <span className="gu-topbar-name">{appName}</span>
    </>
  );
  return (
    <header className="gu-topbar">
      {shell && (
        <button
          type="button"
          className="gu-icon-button gu-topbar-sidebar-button"
          aria-label="Open sidebar"
          aria-controls={shell.sidebarId}
          aria-expanded={shell.sidebarOpen}
          onClick={(event) => shell.openSidebar(event.currentTarget)}
        >
          <MenuIcon />
        </button>
      )}
      <div className="gu-topbar-brand">
        {/* Named by the app: on a narrow bar with tabs the name is hidden, and the mark has no text */}
        {href ? (
          <a className="gu-topbar-home" href={href} aria-label={appName}>
            {brand}
          </a>
        ) : (
          brand
        )}
        {version ? <span className="gu-topbar-version">{version}</span> : null}
      </div>
      {tabs ? <div className="gu-topbar-tabs">{tabs}</div> : null}
      <span className="gu-topbar-spacer" />
      <div className="gu-topbar-actions">
        {help}
        {actions}
        <ThemeSwitch />
      </div>
    </header>
  );
}
