# @plotisha/engine-core

## 0.1.0

First release.

- `createEngineClient`: GraphQL client for Plotisha Engine with key checks, an in-memory cache, request deduplication, timeouts, retries for queries and typed `EngineError`s.
- `createProjectStore`: project, plots, counts, filters, selection, hover and plot details.
- CTA helpers: `validateCtas`, `ctasForStatus`, `resolveLinkHref`, `validateInquiryForm` (same rules as the API), `buildInquiryInput` and `createInquirySubmitter` (one submission at a time).
- Geometry and formatting helpers.
