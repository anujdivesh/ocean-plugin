"use client";

import type { ReactNode } from "react";
import styles from "../page.module.css";

type CardProps = {
  title: ReactNode;
  /** Small line under the title. */
  subtitle?: ReactNode;
  /** Show the COSPPaC logo before the title. */
  logo?: boolean;
  /** Extra header buttons, shown before the collapse toggle while expanded. */
  actions?: ReactNode;
  collapsed: boolean;
  onToggle: () => void;
  className: string;
  children: ReactNode;
};

/** Floating card with the SPC header band; the header toggles it open and closed. */
export default function Card({ title, subtitle, logo = false, actions, collapsed, onToggle, className, children }: CardProps) {
  return (
    <section className={`${styles.card} ${className} ${collapsed ? styles.collapsed : ""}`}>
      <header className={styles.cardHeader}>
        <button type="button" className={styles.headerToggle} onClick={onToggle} aria-expanded={!collapsed}>
          {logo && <span className={styles.logo} role="img" aria-label="COSPPaC" />}
          <span className={styles.headerText}>
            <span className={styles.cardTitle}>{title}</span>
            {subtitle && <span className={styles.cardSub}>{subtitle}</span>}
          </span>
        </button>
        {!collapsed && actions}
        <button
          type="button"
          className={`${styles.chevron} ${collapsed ? "" : styles.chevronOpen}`}
          onClick={onToggle}
          aria-expanded={!collapsed}
          aria-label={collapsed ? "Expand" : "Collapse"}
        >
          ›
        </button>
      </header>
      {!collapsed && <div className={styles.cardBody}>{children}</div>}
    </section>
  );
}
