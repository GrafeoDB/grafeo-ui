// @grafeo-db/ui/shell: the app shell and its bars, tabs and sidebar, the shortcut help, the stats panel and the theme.

export * from "./theme.js";
export { AppShell } from "../shell/AppShell.js";
export type { AppShellProps, ShellVariant } from "../shell/AppShell.js";
export { NARROW_QUERY, PHONE_QUERY, useNarrow, usePhone } from "../shell/useMediaQuery.js";
export { TopBar } from "../shell/TopBar.js";
export type { TopBarProps } from "../shell/TopBar.js";
export { QueryTabs } from "../shell/QueryTabs.js";
export type { QueryTab, QueryTabsProps } from "../shell/QueryTabs.js";
export { Fold, Sidebar, SidebarGroup, SidebarItem, SidebarList, SidebarSection } from "../shell/Sidebar.js";
export type { FoldProps, SidebarGroupProps, SidebarItemProps, SidebarListProps, SidebarProps, SidebarSectionProps } from "../shell/Sidebar.js";
export { PhoneTabs } from "../shell/PhoneTabs.js";
export type { PhoneTab, PhoneTabsProps } from "../shell/PhoneTabs.js";
export { StatusBar, StatusItem } from "../shell/StatusBar.js";
export type { StatusBarProps, StatusItemProps } from "../shell/StatusBar.js";
export { ShortcutHelp } from "../page/ShortcutHelp.js";
export type { Shortcut, ShortcutHelpProps } from "../page/ShortcutHelp.js";
export { STATS_EMPTY_NOTE, STATS_LOADING_NOTE, StatsPanel } from "../panels/StatsPanel.js";
export type { Stat, StatsPanelProps } from "../panels/StatsPanel.js";
