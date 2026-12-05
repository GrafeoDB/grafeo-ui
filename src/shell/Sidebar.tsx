import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@ui-sdk/react/collapsible";
import { useId, type ComponentProps, type ReactNode } from "react";
import type { Refusal } from "../states.js";
import { StateNote } from "../StateNote.js";
import { Tooltip } from "../page/Tooltip.js";
import { useShell } from "./context.js";

export interface SidebarProps {
  children?: ReactNode;
}

/** The sidebar's column of sections. */
export function Sidebar({ children }: SidebarProps) {
  return <div className="gu-sidebar">{children}</div>;
}

export interface SidebarSectionProps {
  /** The section title in sentence case; it names the item list. The uppercase look is CSS only. */
  title: string;
  /** The server refused this section's data: the refusal shows in place of the items. */
  refused?: Refusal;
  /** Content other than items (key-value rows, a part with its own list): shown as is, without the item list. */
  plain?: boolean;
  children?: ReactNode;
}

/** A sidebar section: a mono uppercase eyebrow with a hairline above, then its items. */
export function SidebarSection({ title, refused, plain = false, children }: SidebarSectionProps) {
  const id = useId();
  let body: ReactNode;
  if (refused) body = <StateNote kind={refused} />;
  else if (plain) body = <div className="gu-sidebar-body">{children}</div>;
  else body = <SidebarList aria-labelledby={id}>{children}</SidebarList>;
  return (
    // A named group, not a region: the sidebar is the landmark, its sections are not one each
    <div className="gu-sidebar-section" role="group" aria-labelledby={id}>
      <h2 className="gu-eyebrow gu-sidebar-title" id={id}>
        {title}
      </h2>
      {body}
    </div>
  );
}

export interface SidebarGroupProps {
  /** The group's eyebrow heading in sentence case; it names the group. */
  title: string;
  children?: ReactNode;
}

/** A group inside a `plain` section, such as Downloads under Data: an eyebrow heading that names it, 12px after the last. */
export function SidebarGroup({ title, children }: SidebarGroupProps) {
  const id = useId();
  return (
    <div className="gu-sidebar-group" role="group" aria-labelledby={id}>
      <h3 className="gu-eyebrow" id={id}>
        {title}
      </h3>
      {children}
    </div>
  );
}

export type SidebarListProps = ComponentProps<"ul">;

/**
 * A list of `SidebarItem`s: the one a section draws for its items, for more lists inside a `plain` section (such
 * as examples under a heading). Name it with `aria-label` or `aria-labelledby`.
 */
export function SidebarList({ className, ...props }: SidebarListProps) {
  return <ul role="list" {...props} className={className ? `gu-sidebar-list ${className}` : "gu-sidebar-list"} />;
}

export type FoldProps = Omit<ComponentProps<typeof Collapsible>, "title" | "children" | "className"> & {
  /** The button's text in sentence case; it names the button. The uppercase look is CSS only. */
  title: string;
  className?: string;
  children?: ReactNode;
};

/**
 * A group that folds under its eyebrow, such as a long list of procedures in a sidebar section: UI SDK's collapsible,
 * folded by default (`defaultOpen`, or `open` with `onOpenChange` in the app). The chevron turns as it opens.
 */
export function Fold({ title, className, children, ...props }: FoldProps) {
  return (
    <Collapsible {...props} className={className ? `gu-fold ${className}` : "gu-fold"}>
      <CollapsibleTrigger className="gu-fold-trigger">
        <span className="gu-eyebrow">{title}</span>
      </CollapsibleTrigger>
      <CollapsiblePanel>{children}</CollapsiblePanel>
    </Collapsible>
  );
}

export interface SidebarItemProps {
  /** The item's name; it is the button's accessible name exactly. */
  label: string;
  /** Secondary text on the right (counts), linked as the description. */
  meta?: ReactNode;
  active?: boolean;
  onClick?(): void;
  /** Shown but not usable: `aria-disabled`, still focusable, a click does nothing. */
  disabled?: boolean;
  /**
   * Why it is disabled, linked as part of the description (after `meta`) and shown after the label as a tooltip, on
   * a press too; only read while `disabled`. Pass it whether or not the item is disabled, so the item keeps focus
   * when `disabled` changes.
   */
  disabledReason?: string;
}

/** One row in a section's list: a 28px button. On narrow screens a click also closes the sidebar drawer. */
export function SidebarItem({ label, meta, active = false, onClick, disabled = false, disabledReason }: SidebarItemProps) {
  const metaId = useId();
  const reasonId = useId();
  const shell = useShell();
  const hasMeta = meta !== undefined && meta !== null && meta !== "";
  const reason = disabled && disabledReason ? disabledReason : undefined;
  // The description is meta then reason, from the item's own text: an aria-describedby given here replaces the
  // tooltip's, which only shows the reason
  const describedBy = [hasMeta ? metaId : null, reason ? reasonId : null].filter(Boolean).join(" ") || undefined;
  const button = (
    <button
      type="button"
      className="gu-sidebar-item"
      aria-label={label}
      aria-describedby={describedBy}
      aria-current={active ? "true" : undefined}
      aria-disabled={disabled ? "true" : undefined}
      // The full label of one cut short; a reason shows as the tooltip instead
      title={reason ? undefined : label}
      onClick={() => {
        if (disabled) return;
        onClick?.();
        shell?.closeSidebar();
      }}
    >
      <span className="gu-sidebar-item-label">{label}</span>
      {hasMeta ? (
        <span className="gu-sidebar-item-meta" id={metaId}>
          {meta}
        </span>
      ) : null}
      {reason ? (
        <span className="gu-sr-only" id={reasonId}>
          {reason}
        </span>
      ) : null}
    </button>
  );
  return (
    <li className="gu-sidebar-entry">
      {disabledReason ? (
        // The label too: one cut short shows in full, as its title does while the item works
        <Tooltip content={`${label}: ${disabledReason}`} side="right" disabled={!reason} openOnPress>
          {button}
        </Tooltip>
      ) : (
        button
      )}
    </li>
  );
}
