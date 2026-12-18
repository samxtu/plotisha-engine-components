import { css } from "lit";

/**
 * Design tokens. Override any of them on the element or an ancestor, e.g.
 *   plotisha-map { --plotisha-color-primary: #7c3aed; --plotisha-radius: 6px; }
 */
export const tokens = css`
  :host {
    --_primary: var(--plotisha-color-primary, #047857);
    --_on-primary: var(--plotisha-color-on-primary, #ffffff);
    --_secondary: var(--plotisha-color-secondary, #1e293b);
    --_on-secondary: var(--plotisha-color-on-secondary, #ffffff);
    --_font: var(--plotisha-font-family, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif);
    --_font-size: var(--plotisha-font-size, 14px);
    --_radius: var(--plotisha-radius, 12px);
    --_space: var(--plotisha-space, 16px);
    --_panel-bg: var(--plotisha-panel-bg, #ffffff);
    --_panel-text: var(--plotisha-panel-text, #0f172a);
    --_panel-muted: var(--plotisha-panel-muted, #475569);
    --_panel-border: var(--plotisha-panel-border, rgba(15, 23, 42, 0.1));
    --_panel-shadow: var(--plotisha-panel-shadow, 0 10px 30px rgba(15, 23, 42, 0.18));
    --_panel-width: var(--plotisha-panel-width, 340px);
    --_cta-radius: var(--plotisha-cta-radius, 10px);
    --_focus: var(--plotisha-focus-ring, #2563eb);
    --_error: var(--plotisha-color-error, #b91c1c);
    --_success: var(--plotisha-color-success, #047857);
    --_sheet-max: var(--plotisha-sheet-max-height, 72%);
    font-family: var(--_font);
    font-size: var(--_font-size);
    color: var(--_panel-text);
  }
`;

export const shared = css`
  *,
  *::before,
  *::after {
    box-sizing: border-box;
  }
  .sr-only {
    position: absolute !important;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }
  button {
    font: inherit;
  }
  :focus-visible {
    outline: 3px solid var(--_focus);
    outline-offset: 2px;
  }
  @media (prefers-reduced-motion: reduce) {
    *,
    *::before,
    *::after {
      animation-duration: 0.01ms !important;
      transition-duration: 0.01ms !important;
    }
  }
`;

export const buttons = css`
  .cta {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-height: 44px;
    padding: 10px 16px;
    border-radius: var(--_cta-radius);
    border: 1px solid transparent;
    font-weight: 600;
    line-height: 1.2;
    cursor: pointer;
    text-decoration: none;
    text-align: center;
    transition: filter 0.15s ease, background-color 0.15s ease;
    width: 100%;
  }
  .cta:hover {
    filter: brightness(0.95);
  }
  .cta[disabled] {
    cursor: progress;
    opacity: 0.7;
  }
  .cta.primary {
    background: var(--cta-bg, var(--_primary));
    color: var(--cta-fg, var(--_on-primary));
  }
  .cta.secondary {
    background: var(--cta-bg, var(--_secondary));
    color: var(--cta-fg, var(--_on-secondary));
  }
  .cta.outline {
    background: transparent;
    border-color: var(--cta-bg, var(--_primary));
    color: var(--cta-fg, var(--cta-bg, var(--_primary)));
  }
  .cta.ghost {
    background: transparent;
    color: var(--cta-fg, var(--cta-bg, var(--_primary)));
  }
  .icon-button {
    display: inline-grid;
    place-items: center;
    width: 44px;
    height: 44px;
    margin: -8px -8px -8px 0;
    border: 0;
    border-radius: 999px;
    background: transparent;
    color: var(--_panel-muted);
    cursor: pointer;
  }
  .icon-button:hover {
    background: rgba(15, 23, 42, 0.06);
  }
  .spinner {
    width: 16px;
    height: 16px;
    border-radius: 50%;
    border: 2px solid currentColor;
    border-right-color: transparent;
    animation: spin 0.8s linear infinite;
  }
  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }
`;
