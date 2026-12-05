import { useId, type ReactNode } from "react";
import { BREADCRUMB_LABEL } from "../states.js";
import { isSlotContent as present } from "./slot.js";

export interface PageProps {
  title: ReactNode;
  /** One line under the title: counts, the host, what the page is for. */
  meta?: ReactNode;
  /** Above the title, for a page inside another: `Databases / movies`. */
  breadcrumb?: ReactNode;
  /** The page's own actions, right of the title. */
  actions?: ReactNode;
  children?: ReactNode;
}


/** A full page in the shell's main area: a header over a hairline, then the content, scrolling. */
export function Page({ title, meta, breadcrumb, actions, children }: PageProps) {
  return (
    <div className="gu-page">
      <div className="gu-page-inner">
        <header className="gu-page-header">
          <div className="gu-page-heading">
            {present(breadcrumb) ? <nav className="gu-page-breadcrumb" aria-label={BREADCRUMB_LABEL}>{breadcrumb}</nav> : null}
            <h1 className="gu-page-title">{title}</h1>
            {present(meta) ? <p className="gu-page-meta">{meta}</p> : null}
          </div>
          {present(actions) ? <div className="gu-page-actions">{actions}</div> : null}
        </header>
        {children}
      </div>
    </div>
  );
}

export interface PageSectionProps {
  title: string;
  /** One line of context under the eyebrow. */
  description?: ReactNode;
  /** The section's own action, under the description. */
  action?: ReactNode;
  /** `danger` draws the eyebrow in the destructive colour (the danger zone). */
  tone?: "default" | "danger";
  children?: ReactNode;
}

/** A section of a page: a label column (mono eyebrow, context, action) beside the content, hairline under. */
export function PageSection({ title, description, action, tone = "default", children }: PageSectionProps) {
  const id = useId();
  return (
    <section className="gu-page-section" aria-labelledby={id}>
      <div className="gu-page-section-label">
        <h2 id={id} className={tone === "danger" ? "gu-page-eyebrow gu-page-eyebrow-danger" : "gu-page-eyebrow"}>
          {title}
        </h2>
        {present(description) ? <p className="gu-page-section-text">{description}</p> : null}
        {present(action) ? <div className="gu-page-section-action">{action}</div> : null}
      </div>
      <div className="gu-page-section-body">{children}</div>
    </section>
  );
}
