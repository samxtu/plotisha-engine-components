// Synthetic Plotisha Engine responses for browser tests (no real customer data).
const ORIGIN = [33.43, -8.53]; // lng, lat near Chunya, Mbeya
const SIZE = 0.0006;
const STATUSES = ["available", "available", "reserved", "available", "sold", "available"];

export const PROJECT_ID = "11111111-1111-4111-8111-111111111111";
export const PROJECT_SLUG = "demo-estate";

function square(x, y) {
  return { type: "Polygon", coordinates: [[[x, y], [x + SIZE, y], [x + SIZE, y + SIZE], [x, y + SIZE], [x, y]]] };
}

export const plots = Array.from({ length: 24 }, (_, i) => {
  const col = i % 6;
  const row = Math.floor(i / 6);
  const id = `00000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`;
  return {
    type: "Feature",
    id,
    geometry: square(ORIGIN[0] + col * (SIZE + 0.0001), ORIGIN[1] + row * (SIZE + 0.0001)),
    properties: {
      kind: "plot",
      id,
      plotNumber: String(i + 1),
      blockNumber: row < 2 ? "A" : "B",
      status: STATUSES[i % STATUSES.length],
      price: 4000000 + i * 250000,
      areaSize: 450 + i * 10,
      plotUsage: i % 5 === 0 ? "Commercial" : "Residential",
      fillColor: "#10b981",
    },
  };
});

const boundary = {
  type: "Feature",
  id: PROJECT_ID,
  geometry: {
    type: "Polygon",
    coordinates: [[[ORIGIN[0] - 0.0002, ORIGIN[1] - 0.0002], [ORIGIN[0] + 0.0044, ORIGIN[1] - 0.0002], [ORIGIN[0] + 0.0044, ORIGIN[1] + 0.003], [ORIGIN[0] - 0.0002, ORIGIN[1] + 0.003], [ORIGIN[0] - 0.0002, ORIGIN[1] - 0.0002]]],
  },
  properties: { kind: "project_boundary", id: PROJECT_ID, name: "Demo Estate", plotishaVerified: true },
};

export const project = {
  id: PROJECT_ID, slug: PROJECT_SLUG, name: "Demo Estate", region: "Mbeya", district: "Chunya", ward: "Chokaa",
  location: "Chunya town", status: "ACTIVE", center: { lat: ORIGIN[1] + 0.0013, lng: ORIGIN[0] + 0.002 },
  plotStats: { total: 24, available: 12, reserved: 4, sold: 4 }, priceRange: { min: 4000000, max: 9750000 },
  primaryImageUrl: null, plotishaVerified: true, isDemo: true, isTest: false,
};

export function plotDetail(id) {
  const f = plots.find((p) => p.id === id);
  if (!f) return null;
  const p = f.properties;
  return {
    id, projectId: PROJECT_ID, plotNumber: p.plotNumber, blockNumber: p.blockNumber, status: p.status.toUpperCase(),
    price: p.price, areaSize: p.areaSize, calculatedAreaSize: p.areaSize - 3, plotUsage: p.plotUsage, location: "Chokaa, Chunya",
    center: null, images: [], paymentTemplate: { downPayment: 1000000, installmentAmount: 500000, installmentFrequency: "MONTHLY", numberOfInstallments: 6 },
    project: { id: PROJECT_ID, name: "Demo Estate", slug: PROJECT_SLUG, plotishaVerified: true },
  };
}

/** Answers an Engine GraphQL request the way the real API would. */
export function respond(body) {
  const q = body.query;
  if (q.includes("engineProjectMap")) {
    return { data: { engineProject: project, engineProjectMap: { type: "FeatureCollection", features: [boundary, ...plots] } } };
  }
  if (q.includes("enginePlot(")) return { data: { enginePlot: plotDetail(body.variables.id) } };
  if (q.includes("engineSubmitInquiry")) {
    const input = body.variables.input;
    if (!input.phone || input.phone.length < 7) {
      return { data: { engineSubmitInquiry: { inquiry: null, errors: [{ field: "phone", message: "Enter a valid phone number, e.g. +255712345678." }] } } };
    }
    return {
      data: { engineSubmitInquiry: { errors: null, inquiry: { id: "inq-1", status: "NEW", inquiryType: input.inquiryType ?? "GENERAL", isTest: true, createdAt: new Date().toISOString() } } },
    };
  }
  return { errors: [{ message: "Unexpected operation in test", extensions: { code: "BAD_USER_INPUT" } }] };
}
