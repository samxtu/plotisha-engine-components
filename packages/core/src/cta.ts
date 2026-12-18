import { EngineError } from "./errors";
import type { EngineClient } from "./client";
import type { FieldError, Inquiry, InquiryInput, InquiryType, PlotStatus } from "./types";
import { INQUIRY_TYPES, PLOT_STATUSES } from "./types";
import { isSafeCssColor, isSafeLinkUrl } from "./security";

/** Optional inquiry form fields. Name and phone are always asked for. */
export type InquiryField = "email" | "message" | "preferredVisitDate";

export type CtaAction =
  /** Built-in form that calls engineSubmitInquiry. */
  | {
      type: "inquiry";
      inquiryType: InquiryType;
      /** Extra fields to show. SITE_VISIT always shows preferredVisitDate. Default ["email", "message"]. */
      fields?: InquiryField[];
      /** Marketer referral code sent with every inquiry from this button. */
      referralCode?: string;
      /** Shown after a successful submission. */
      successMessage?: string;
    }
  /** No built-in behaviour: the page handles the `plotisha-cta-click` event. */
  | { type: "event" }
  /** Opens a URL. {plotId} {plotNumber} {blockNumber} {projectId} {projectSlug} are replaced. */
  | { type: "link"; href: string; target?: "_self" | "_blank" };

export type CtaVariant = "primary" | "secondary" | "outline" | "ghost";

export interface CtaConfig {
  /** Stable id, returned in every event. */
  id: string;
  label: string;
  action: CtaAction;
  variant?: CtaVariant;
  /** Button background (any CSS colour). */
  color?: string;
  /** Button text colour. */
  textColor?: string;
  /** Plot states that show this button. Default ["AVAILABLE"]. */
  showFor?: PlotStatus[];
  /** Lower comes first. Default: position in the array. */
  order?: number;
  hidden?: boolean;
}

export interface CtaValidation {
  ctas: CtaConfig[];
  errors: string[];
}

/** Checks a CTA list and drops invalid entries (each one is reported in `errors`). */
export function validateCtas(input: unknown): CtaValidation {
  const errors: string[] = [];
  const ctas: CtaConfig[] = [];
  if (input == null) return { ctas, errors };
  if (!Array.isArray(input)) return { ctas, errors: ["ctas must be an array"] };
  const ids = new Set<string>();
  input.forEach((raw, index) => {
    const c = raw as Partial<CtaConfig> | null;
    const where = `ctas[${index}]`;
    if (!c || typeof c !== "object") return errors.push(`${where} must be an object`);
    if (!c.id || typeof c.id !== "string") return errors.push(`${where}.id is required`);
    if (ids.has(c.id)) return errors.push(`${where}.id "${c.id}" is used twice`);
    if (!c.label || typeof c.label !== "string") return errors.push(`${where}.label is required`);
    const a = c.action as CtaAction | undefined;
    if (!a || typeof a !== "object") return errors.push(`${where}.action is required`);
    if (a.type === "inquiry") {
      if (!INQUIRY_TYPES.includes(a.inquiryType)) {
        return errors.push(`${where}.action.inquiryType must be one of ${INQUIRY_TYPES.join(", ")}`);
      }
    } else if (a.type === "link") {
      if (!a.href || typeof a.href !== "string") return errors.push(`${where}.action.href is required`);
      if (!isSafeLinkUrl(a.href)) {
        return errors.push(`${where}.action.href must be an http(s), mailto:, tel: or relative URL`);
      }
      if (a.target != null && a.target !== "_self" && a.target !== "_blank") {
        return errors.push(`${where}.action.target must be "_self" or "_blank"`);
      }
    } else if (a.type !== "event") {
      return errors.push(`${where}.action.type must be "inquiry", "event" or "link"`);
    }
    if (c.showFor && (!Array.isArray(c.showFor) || c.showFor.some((s) => !PLOT_STATUSES.includes(s)))) {
      return errors.push(`${where}.showFor must list AVAILABLE, RESERVED or SOLD`);
    }
    if (c.color != null && !isSafeCssColor(c.color)) return errors.push(`${where}.color must be a CSS colour`);
    if (c.textColor != null && !isSafeCssColor(c.textColor)) return errors.push(`${where}.textColor must be a CSS colour`);
    ids.add(c.id);
    ctas.push(c as CtaConfig);
  });
  return { ctas, errors };
}

/** The CTAs to show for a plot in the given state, in display order. */
export function ctasForStatus(ctas: CtaConfig[], status: PlotStatus): CtaConfig[] {
  return ctas
    .map((cta, index) => ({ cta, index }))
    .filter(({ cta }) => !cta.hidden && (cta.showFor ?? ["AVAILABLE"]).includes(status))
    .sort((a, b) => (a.cta.order ?? a.index) - (b.cta.order ?? b.index) || a.index - b.index)
    .map(({ cta }) => cta);
}

export interface LinkContext {
  plotId: string;
  plotNumber: string;
  blockNumber?: string | null;
  projectId?: string | null;
  projectSlug?: string | null;
}

/**
 * Fills {plotId} {plotNumber} {blockNumber} {projectId} {projectSlug} in a link CTA's href.
 * Returns "about:blank" for links that are not http(s), mailto:, tel: or relative.
 */
export function resolveLinkHref(href: string, ctx: LinkContext): string {
  if (!isSafeLinkUrl(href)) return "about:blank";
  const values: Record<string, string> = {
    plotId: ctx.plotId,
    plotNumber: ctx.plotNumber,
    blockNumber: ctx.blockNumber ?? "",
    projectId: ctx.projectId ?? "",
    projectSlug: ctx.projectSlug ?? "",
  };
  return href.replace(/\{(plotId|plotNumber|blockNumber|projectId|projectSlug)\}/g, (_, k: string) => encodeURIComponent(values[k]));
}

// ─── Inquiry form ───────────────────────────────────────────────────────────

/** Same rules as the API (validateInquiry in Plotisha Engine). */
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^\+?[0-9][0-9\s-]{5,18}[0-9]$/;

export interface InquiryFormValues {
  name: string;
  phone: string;
  email?: string;
  message?: string;
  /** yyyy-mm-dd or an ISO date-time. */
  preferredVisitDate?: string;
}

/** Fields shown for an inquiry CTA, in order. */
export function inquiryFields(action: Extract<CtaAction, { type: "inquiry" }>): Array<keyof InquiryFormValues> {
  const extra = new Set<InquiryField>(action.fields ?? ["email", "message"]);
  if (action.inquiryType === "SITE_VISIT") extra.add("preferredVisitDate");
  const order: InquiryField[] = ["email", "preferredVisitDate", "message"];
  return ["name", "phone", ...order.filter((f) => extra.has(f))];
}

/** Converts a date input value (yyyy-mm-dd) to an ISO date-time at 09:00 local time. */
export function toVisitDateTime(value: string | undefined): string | undefined {
  if (!value) return undefined;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split("-").map(Number);
    return new Date(y, m - 1, d, 9, 0, 0).toISOString();
  }
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toISOString();
}

/** Validates a visitor's inquiry before it is sent. Empty array = valid. */
export function validateInquiryForm(values: InquiryFormValues, inquiryType: InquiryType, now: Date = new Date()): FieldError[] {
  const errors: FieldError[] = [];
  const name = values.name?.trim() ?? "";
  if (name.length < 2 || name.length > 120) errors.push({ field: "name", message: "Enter your name (2 to 120 characters)." });
  if (!PHONE_RE.test(values.phone?.trim() ?? "")) {
    errors.push({ field: "phone", message: "Enter a valid phone number, e.g. +255712345678." });
  }
  if (values.email?.trim() && !EMAIL_RE.test(values.email.trim())) {
    errors.push({ field: "email", message: "Enter a valid email address." });
  }
  if (values.message && values.message.length > 2000) {
    errors.push({ field: "message", message: "Keep the message under 2000 characters." });
  }
  if (inquiryType === "SITE_VISIT") {
    const iso = toVisitDateTime(values.preferredVisitDate);
    const date = iso ? new Date(iso) : null;
    if (!date || Number.isNaN(date.getTime()) || date.getTime() <= now.getTime()) {
      errors.push({ field: "preferredVisitDate", message: "Choose a visit date in the future." });
    }
  }
  return errors;
}

/** Builds engineSubmitInquiry input from form values and the selected plot. */
export function buildInquiryInput(params: {
  values: InquiryFormValues;
  action: Extract<CtaAction, { type: "inquiry" }>;
  project: string;
  plotId?: string | null;
  sourceUrl?: string;
}): InquiryInput {
  const { values, action } = params;
  const input: InquiryInput = {
    projectIdOrSlug: params.project,
    name: values.name.trim(),
    phone: values.phone.trim(),
    inquiryType: action.inquiryType,
  };
  if (params.plotId) input.plotId = params.plotId;
  if (values.email?.trim()) input.email = values.email.trim();
  if (values.message?.trim()) input.message = values.message.trim();
  if (action.inquiryType === "SITE_VISIT") input.preferredVisitDate = toVisitDateTime(values.preferredVisitDate);
  if (action.referralCode) input.referralCode = action.referralCode;
  if (params.sourceUrl) input.sourceUrl = params.sourceUrl.slice(0, 500);
  return input;
}

// ─── Submission state ──────────────────────────────────────────────────────

export type SubmissionState =
  | { status: "idle" }
  | { status: "submitting" }
  | { status: "success"; inquiry: Inquiry }
  | { status: "error"; error: EngineError; fieldErrors: FieldError[] };

export interface InquirySubmitter {
  readonly state: SubmissionState;
  subscribe(listener: (state: SubmissionState) => void): () => void;
  /**
   * Sends once. While a submission is in flight, further calls return the same
   * promise, so double clicks never create two inquiries.
   */
  submit(input: InquiryInput): Promise<Inquiry>;
  reset(): void;
}

export function createInquirySubmitter(client: Pick<EngineClient, "submitInquiry">): InquirySubmitter {
  let state: SubmissionState = { status: "idle" };
  let inFlight: Promise<Inquiry> | null = null;
  const listeners = new Set<(s: SubmissionState) => void>();
  const set = (next: SubmissionState) => {
    state = next;
    listeners.forEach((l) => l(state));
  };
  return {
    get state() {
      return state;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    submit(input) {
      if (inFlight) return inFlight;
      set({ status: "submitting" });
      inFlight = client
        .submitInquiry(input)
        .then((inquiry) => {
          set({ status: "success", inquiry });
          return inquiry;
        })
        .catch((err: unknown) => {
          const error = err instanceof EngineError ? err : new EngineError("UNKNOWN", String((err as Error)?.message ?? err));
          set({ status: "error", error, fieldErrors: error.fieldErrors });
          throw error;
        })
        .finally(() => {
          inFlight = null;
        });
      return inFlight;
    },
    reset() {
      if (!inFlight) set({ status: "idle" });
    },
  };
}
