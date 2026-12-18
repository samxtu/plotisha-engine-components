# @plotisha/engine-core

## 0.1.1

### Patch Changes

- 21e32a1: Security, performance and test improvements.

  **Security**

  - Link CTAs accept only http(s), `mailto:`, `tel:` and relative URLs. `javascript:` and `data:` links are refused, and `resolveLinkHref` returns `about:blank` for them.
  - CTA `color` / `textColor` and status colours must be plain CSS colours, so configuration cannot add other CSS to the page.
  - The client refuses `http://` endpoints (except localhost), so a key is never sent unencrypted, and never sends the page's cookies to the API.
  - Tile attribution is cleaned before the map library inserts it: text and http(s) links are kept, everything else is removed. Tile URLs must be http(s).
  - Plot photos load only from http(s) URLs. Map features with missing, non-numeric or out-of-range coordinates are dropped instead of breaking the map.
  - New helpers: `isSafeLinkUrl`, `isSafeResourceUrl`, `isSafeCssColor`, `isSecureEndpoint`, `hasValidCoordinates`.

  **Performance and reliability**

  - Hovering a plot no longer re-renders the whole element, and the effective configuration is cached between renders.
  - The Leaflet map draws all plots in one layer and skips restyling plots whose style did not change. The Google Maps renderer restyles only the plots that change on hover and selection.
  - Retries use jittered exponential backoff and honour `Retry-After` (a wait over 10 seconds returns the error instead).
  - The query cache is capped (`cacheMaxEntries`, default 100). One caller aborting no longer cancels a request other callers share, and an already-aborted signal sends nothing.
  - `VERSION` is now kept in sync with each package's version on release.

  **Tests**

  - 37 new tests, including the React package's first: component rendering, events, refs and server rendering.

## 0.1.0

First release.

- `createEngineClient`: GraphQL client for Plotisha Engine with key checks, an in-memory cache, request deduplication, timeouts, retries for queries and typed `EngineError`s.
- `createProjectStore`: project, plots, counts, filters, selection, hover and plot details.
- CTA helpers: `validateCtas`, `ctasForStatus`, `resolveLinkHref`, `validateInquiryForm` (same rules as the API), `buildInquiryInput` and `createInquirySubmitter` (one submission at a time).
- Geometry and formatting helpers.
