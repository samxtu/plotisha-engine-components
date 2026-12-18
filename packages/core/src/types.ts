/** Public availability states of a plot, exactly as Plotisha Engine returns them. */
export type PlotStatus = "AVAILABLE" | "RESERVED" | "SOLD";

export const PLOT_STATUSES: readonly PlotStatus[] = ["AVAILABLE", "RESERVED", "SOLD"];

/** What a website visitor asks for when they submit an inquiry. */
export type InquiryType = "GENERAL" | "PLOT_PURCHASE" | "SITE_VISIT";

export const INQUIRY_TYPES: readonly InquiryType[] = ["GENERAL", "PLOT_PURCHASE", "SITE_VISIT"];

export interface LatLng {
  lat: number;
  lng: number;
}

/** [[south, west], [north, east]] in degrees. */
export type Bounds = [[number, number], [number, number]];

export interface PlotStats {
  total: number;
  available: number;
  reserved: number;
  sold: number;
}

export interface PriceRange {
  min: number | null;
  max: number | null;
}

export interface EngineImage {
  id: string;
  url: string;
  thumbnailUrl: string | null;
  isPrimary: boolean;
}

/** A project as returned by `engineProject` (fields used by the components). */
export interface ProjectSummary {
  id: string;
  slug: string | null;
  name: string;
  region: string;
  district: string;
  ward: string;
  location: string | null;
  status: string;
  center: LatLng | null;
  plotStats: PlotStats;
  priceRange: PriceRange;
  primaryImageUrl: string | null;
  plotishaVerified: boolean;
  isDemo: boolean;
  isTest: boolean;
}

export type Position = [number, number] | [number, number, number];

export interface PolygonGeometry {
  type: "Polygon";
  coordinates: Position[][];
}

export interface MultiPolygonGeometry {
  type: "MultiPolygon";
  coordinates: Position[][][];
}

export type AreaGeometry = PolygonGeometry | MultiPolygonGeometry;

export interface PlotFeatureProperties {
  kind: "plot";
  id: string;
  plotNumber: string;
  blockNumber: string | null;
  /** Normalised to upper case by the core (the API's GeoJSON uses lower case). */
  status: PlotStatus;
  price: number | null;
  areaSize: number | null;
  plotUsage: string | null;
  fillColor?: string;
}

export interface BoundaryFeatureProperties {
  kind: "project_boundary";
  id: string;
  name: string;
  plotishaVerified: boolean;
}

export interface PlotFeature {
  type: "Feature";
  id: string;
  geometry: AreaGeometry;
  properties: PlotFeatureProperties;
}

export interface BoundaryFeature {
  type: "Feature";
  id: string;
  geometry: AreaGeometry;
  properties: BoundaryFeatureProperties;
}

/** `engineProjectMap`: the project boundary followed by one feature per plot. */
export interface ProjectMap {
  type: "FeatureCollection";
  features: Array<PlotFeature | BoundaryFeature>;
}

export interface PaymentTemplate {
  downPayment: number | null;
  installmentAmount: number | null;
  installmentFrequency: string | null;
  numberOfInstallments: number | null;
}

/** One plot as returned by `enginePlot`. */
export interface PlotDetail {
  id: string;
  projectId: string;
  plotNumber: string;
  blockNumber: string | null;
  status: PlotStatus;
  price: number | null;
  areaSize: number | null;
  calculatedAreaSize: number | null;
  plotUsage: string | null;
  location: string | null;
  center: LatLng | null;
  images: EngineImage[];
  paymentTemplate: PaymentTemplate | null;
  project: { id: string; name: string; slug: string | null; plotishaVerified: boolean };
}

export interface PlotListItem {
  id: string;
  plotNumber: string;
  blockNumber: string | null;
  status: PlotStatus;
  price: number | null;
  areaSize: number | null;
  plotUsage: string | null;
}

export interface PlotConnection {
  nodes: PlotListItem[];
  total: number;
  limit: number;
  offset: number;
  hasMore: boolean;
}

/** Filter for `enginePlots` and for the store's client-side filtering. */
export interface PlotFilter {
  statuses?: PlotStatus[];
  minPrice?: number;
  maxPrice?: number;
  minArea?: number;
  maxArea?: number;
  plotUsage?: string;
  blockNumber?: string;
}

export type PlotSort = "PLOT_NUMBER" | "PRICE_ASC" | "PRICE_DESC" | "AREA_ASC" | "AREA_DESC";

export interface Pagination {
  /** 1 to 100. Default 20. */
  limit?: number;
  /** 0 to 10,000. Default 0. */
  offset?: number;
}

/** Input of `engineSubmitInquiry`. */
export interface InquiryInput {
  /** Project id or slug. */
  projectIdOrSlug: string;
  plotId?: string;
  name: string;
  phone: string;
  email?: string;
  message?: string;
  inquiryType?: InquiryType;
  /** ISO date-time. Required for SITE_VISIT and must be in the future. */
  preferredVisitDate?: string;
  /** Marketer referral code for attribution. */
  referralCode?: string;
  /** Page where the form was submitted. */
  sourceUrl?: string;
}

export interface Inquiry {
  id: string;
  status: "NEW" | "CONTACTED" | "CLOSED";
  inquiryType: InquiryType;
  /** True when submitted with a development key (no notifications are sent). */
  isTest: boolean;
  createdAt: string;
}

export interface FieldError {
  field: string;
  message: string;
}

export interface Company {
  id: string;
  name: string;
  slug: string | null;
  email: string | null;
  phone: string | null;
  website: string | null;
  logoUrl: string | null;
  description: string | null;
}
