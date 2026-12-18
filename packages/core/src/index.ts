/**
 * @plotisha/engine-core — framework-independent client and state for Plotisha
 * Engine (https://plotisha.tech). No runtime dependencies.
 */
export const VERSION = "0.1.0";

export * from "./types";
export { EngineError, isEngineError, type EngineErrorCode } from "./errors";
export {
  createEngineClient,
  describeKey,
  DEFAULT_ENDPOINT,
  KEY_HEADER,
  type EngineClient,
  type EngineClientOptions,
  type KeyEnvironment,
  type KeyKind,
  type RequestOptions,
} from "./client";
export {
  createProjectStore,
  plotMatchesFilter,
  type LoadStatus,
  type PlotDetailState,
  type ProjectState,
  type ProjectStore,
} from "./store";
export {
  buildInquiryInput,
  createInquirySubmitter,
  ctasForStatus,
  inquiryFields,
  resolveLinkHref,
  toVisitDateTime,
  validateCtas,
  validateInquiryForm,
  type CtaAction,
  type CtaConfig,
  type CtaValidation,
  type CtaVariant,
  type InquiryField,
  type InquiryFormValues,
  type InquirySubmitter,
  type LinkContext,
  type SubmissionState,
} from "./cta";
export { boundsOf, centroidOf, containsPoint, hasValidCoordinates, normalizeProjectMap } from "./geometry";
export { formatArea, formatDate, formatPrice, plotTitle, type PriceFormatOptions } from "./format";
export {
  DEFAULT_STATUS_COLORS,
  DEFAULT_STATUS_LABELS,
  normalizeStatus,
  resolveStatusColors,
  resolveStatusLabels,
} from "./status";
export { isSafeCssColor, isSafeLinkUrl, isSafeResourceUrl, isSecureEndpoint } from "./security";
export * as operations from "./operations";
