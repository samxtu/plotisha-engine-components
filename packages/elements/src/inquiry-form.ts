import { LitElement, css, html, nothing } from "lit";
import {
  inquiryFields,
  validateInquiryForm,
  type CtaAction,
  type CtaConfig,
  type FieldError,
  type InquiryFormValues,
} from "@plotisha/engine-core";
import { buttons, shared, tokens } from "./styles";

export type InquirySubmitResult = { ok: true; message: string } | { ok: false; message: string; fieldErrors: FieldError[] };

type InquiryAction = Extract<CtaAction, { type: "inquiry" }>;

const LABELS: Record<keyof InquiryFormValues, string> = {
  name: "Full name",
  phone: "Phone number",
  email: "Email",
  preferredVisitDate: "Preferred visit date",
  message: "Message",
};

const tomorrow = () => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

/**
 * Built-in inquiry form for a CTA whose action type is "inquiry". Used inside the
 * plot details; you rarely place it yourself.
 *
 * @csspart form - The form.
 * @csspart input - Every input and textarea.
 * @csspart message - Success and error messages.
 */
export class PlotishaInquiryForm extends LitElement {
  static override properties = {
    cta: { attribute: false },
    plotLabel: { attribute: "plot-label" },
    submitHandler: { attribute: false },
    _values: { state: true },
    _errors: { state: true },
    _status: { state: true },
    _message: { state: true },
  };

  static override styles = [
    tokens,
    shared,
    buttons,
    css`
      :host {
        display: block;
      }
      form {
        display: grid;
        gap: 12px;
      }
      .heading {
        margin: 0;
        font-size: 1em;
        font-weight: 700;
      }
      .field {
        display: grid;
        gap: 4px;
      }
      label {
        font-weight: 600;
        font-size: 0.9em;
      }
      .optional {
        font-weight: 400;
        color: var(--_panel-muted);
      }
      input,
      textarea {
        font: inherit;
        width: 100%;
        min-height: 44px;
        padding: 10px 12px;
        border-radius: calc(var(--_radius) * 0.66);
        border: 1px solid var(--_panel-border);
        background: var(--plotisha-input-bg, #ffffff);
        color: var(--_panel-text);
      }
      textarea {
        min-height: 88px;
        resize: vertical;
      }
      [aria-invalid="true"] {
        border-color: var(--_error);
      }
      .error {
        color: var(--_error);
        font-size: 0.85em;
      }
      .message {
        margin: 0;
        padding: 10px 12px;
        border-radius: calc(var(--_radius) * 0.66);
        font-weight: 600;
      }
      .message.success {
        background: color-mix(in srgb, var(--_success) 12%, transparent);
        color: var(--_success);
      }
      .message.error {
        background: color-mix(in srgb, var(--_error) 10%, transparent);
      }
      .actions {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 8px;
      }
    `,
  ];

  cta?: CtaConfig;
  plotLabel = "";
  submitHandler?: (values: InquiryFormValues) => Promise<InquirySubmitResult>;
  private _values: InquiryFormValues = { name: "", phone: "" };
  private _errors: FieldError[] = [];
  private _status: "idle" | "submitting" | "success" | "error" = "idle";
  private _message = "";

  private get action(): InquiryAction | null {
    return this.cta?.action.type === "inquiry" ? this.cta.action : null;
  }

  /** Clears the form (used when another plot is selected). */
  reset(): void {
    this._values = { name: "", phone: "" };
    this._errors = [];
    this._status = "idle";
    this._message = "";
  }

  override focus(): void {
    (this.renderRoot.querySelector("input,textarea") as HTMLElement | null)?.focus();
  }

  private errorFor(field: string) {
    return this._errors.find((e) => e.field === field)?.message;
  }

  private onInput(field: keyof InquiryFormValues, e: Event) {
    this._values = { ...this._values, [field]: (e.target as HTMLInputElement).value };
    if (this._errors.some((x) => x.field === field)) this._errors = this._errors.filter((x) => x.field !== field);
  }

  private async onSubmit(e: Event) {
    e.preventDefault();
    const action = this.action;
    if (!action || this._status === "submitting") return;
    const errors = validateInquiryForm(this._values, action.inquiryType);
    if (errors.length) {
      this._errors = errors;
      this._status = "error";
      this._message = "Check the highlighted fields.";
      await this.updateComplete;
      (this.renderRoot.querySelector('[aria-invalid="true"]') as HTMLElement | null)?.focus();
      return;
    }
    if (!this.submitHandler) return;
    this._status = "submitting";
    this._message = "";
    const result = await this.submitHandler(this._values);
    if (result.ok) {
      this._status = "success";
      this._message = result.message;
      this._errors = [];
    } else {
      this._status = "error";
      this._message = result.message;
      this._errors = result.fieldErrors;
    }
  }

  private cancel() {
    this.dispatchEvent(new CustomEvent("plotisha-form-close", { bubbles: true, composed: true }));
  }

  override render() {
    const action = this.action;
    if (!action || !this.cta) return nothing;
    const fields = inquiryFields(action);
    const submitting = this._status === "submitting";

    if (this._status === "success") {
      return html`
        <div part="form" role="status" aria-live="polite">
          <p class="message success" part="message">${this._message}</p>
          <button class="cta outline" type="button" @click=${this.cancel}>Done</button>
        </div>
      `;
    }

    return html`
      <form part="form" novalidate @submit=${this.onSubmit} aria-busy=${submitting ? "true" : "false"}>
        <p class="heading">${this.cta.label}${this.plotLabel ? html` · ${this.plotLabel}` : nothing}</p>
        ${fields.map((field) => {
          const id = `pe-${field}`;
          const error = this.errorFor(field);
          const required = field === "name" || field === "phone" || field === "preferredVisitDate";
          const common = {
            id,
            invalid: error ? "true" : "false",
            described: error ? `${id}-error` : undefined,
          };
          const input =
            field === "message"
              ? html`<textarea
                  part="input"
                  id=${common.id}
                  name=${field}
                  maxlength="2000"
                  aria-invalid=${common.invalid}
                  aria-describedby=${common.described ?? nothing}
                  .value=${this._values[field] ?? ""}
                  @input=${(e: Event) => this.onInput(field, e)}
                ></textarea>`
              : html`<input
                  part="input"
                  id=${common.id}
                  name=${field}
                  type=${field === "phone" ? "tel" : field === "email" ? "email" : field === "preferredVisitDate" ? "date" : "text"}
                  autocomplete=${field === "name" ? "name" : field === "phone" ? "tel" : field === "email" ? "email" : "off"}
                  inputmode=${field === "phone" ? "tel" : nothing}
                  min=${field === "preferredVisitDate" ? tomorrow() : nothing}
                  ?required=${required}
                  aria-required=${required ? "true" : "false"}
                  aria-invalid=${common.invalid}
                  aria-describedby=${common.described ?? nothing}
                  .value=${this._values[field] ?? ""}
                  @input=${(e: Event) => this.onInput(field, e)}
                />`;
          return html`<div class="field">
            <label for=${id}>${LABELS[field]}${required ? nothing : html` <span class="optional">(optional)</span>`}</label>
            ${input}
            ${error ? html`<span class="error" id="${id}-error">${error}</span>` : nothing}
          </div>`;
        })}
        ${this._status === "error" && this._message
          ? html`<p class="message error" part="message" role="alert">${this._message}</p>`
          : nothing}
        <div class="actions">
          <button class="cta outline" type="button" @click=${this.cancel} ?disabled=${submitting}>Cancel</button>
          <button class="cta primary" type="submit" ?disabled=${submitting}>
            ${submitting ? html`<span class="spinner" aria-hidden="true"></span> Sending…` : "Send"}
          </button>
        </div>
      </form>
    `;
  }
}
