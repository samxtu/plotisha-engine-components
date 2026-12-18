# @plotisha/engine-core

Framework-independent TypeScript client and state for [Plotisha Engine](https://plotisha.tech). It has no runtime dependencies and runs in browsers, Node.js 18+ and edge runtimes.

It powers [`@plotisha/engine-elements`](https://www.npmjs.com/package/@plotisha/engine-elements). Use it directly when you build your own map or UI.

```bash
npm install @plotisha/engine-core
```

## Client

```ts
import { createEngineClient } from "@plotisha/engine-core";

const engine = createEngineClient({ apiKey: "pk_test_…" });

const { project, map } = await engine.getProjectWithMap("kibaoni-chunya-mjini-chokaa-chunya-plots");
const plot = await engine.getPlot(map.features.find((f) => f.properties.kind === "plot")!.id);
const page = await engine.listPlots("your-project", { filter: { statuses: ["AVAILABLE"] }, sort: "PRICE_ASC", pagination: { limit: 20 } });
const inquiry = await engine.submitInquiry({
  projectIdOrSlug: project.id,
  plotId: plot.id,
  name: "Asha",
  phone: "+255712345678",
  inquiryType: "PLOT_PURCHASE",
});
```

| Option | Default | |
|---|---|---|
| `apiKey` | | Publishable `pk_…` key in browsers; a secret `pe_…` key only on servers. |
| `endpoint` | `https://api.plotisha.tech/engine/graphql` | Must be `https://` (`http://` only for localhost), so the key is never sent unencrypted. |
| `fetch` | `globalThis.fetch` | |
| `timeoutMs` | `15000` | |
| `retries` | `1` | For queries after a network error, 429 or 5xx, with jittered backoff that honours `Retry-After`. Mutations are never retried. |
| `cacheTtlMs` | `60000` | In-memory cache for queries. In-flight requests are shared, and one caller aborting does not cancel them for the others. `0` turns caching off. |
| `cacheMaxEntries` | `100` | Most cached results kept; the oldest are dropped first. |

| Method | |
|---|---|
| `request(query, variables?, options?)` | Any Engine GraphQL operation. |
| `getProjectWithMap(project)` | `{ project, map }`: summary plus boundary and plots, in one request. |
| `getPlot(id)` | Plot detail (images, location, payment plan). |
| `listPlots(project, { filter, pagination, sort })` | Paged plot list. |
| `getCompany()` | The key's company. |
| `submitInquiry(input)` | Saves a website inquiry. Invalid fields reject with `VALIDATION_FAILED` and `fieldErrors`. |
| `clearCache(match?)` | |

Errors are `EngineError` instances with `code`, `status`, `fieldErrors` and `retryable`.

## Project store

`createProjectStore` holds what a map UI needs: load state, plots, counts, filters, selection, hover and the selected plot's details.

```ts
import { createEngineClient, createProjectStore } from "@plotisha/engine-core";

const store = createProjectStore({ client: createEngineClient({ apiKey: "pk_test_…" }), project: "your-project" });
store.subscribe((state) => render(state));
await store.load();
store.setFilter({ statuses: ["AVAILABLE"], maxPrice: 10_000_000 });
store.select(store.getState().visiblePlots[0].id); // loads its details into state.detail
```

## Calls to action and inquiries

| Function | |
|---|---|
| `validateCtas(list)` | Checks a CTA list. Returns `{ ctas, errors }`. |
| `ctasForStatus(ctas, status)` | The buttons to show for a plot's state, in display order. |
| `resolveLinkHref(href, plot)` | Fills `{plotId}`, `{plotNumber}`, `{blockNumber}`, `{projectId}` and `{projectSlug}`. Returns `about:blank` for links that are not http(s), `mailto:`, `tel:` or relative. |
| `isSafeLinkUrl`, `isSafeResourceUrl`, `isSafeCssColor`, `isSecureEndpoint` | The checks the components use before a URL or colour reaches the page. |
| `validateInquiryForm(values, inquiryType)` | Checks the form with the same rules as the API. |
| `buildInquiryInput({ values, action, project, plotId, sourceUrl })` | Builds the `engineSubmitInquiry` input. |
| `createInquirySubmitter(client)` | Sends one submission at a time, with `idle` → `submitting` → `success` / `error` state. |

## Helpers

- `boundsOf`, `centroidOf`, `containsPoint`, `normalizeProjectMap` (geometry).
- `formatPrice`, `formatArea`, `formatDate`, `plotTitle` (formatting).
- `DEFAULT_STATUS_COLORS`, `DEFAULT_STATUS_LABELS`, `normalizeStatus` (plot states).
- `describeKey(key)`: whether a key is publishable or secret, and development or production.
- `operations`: the GraphQL documents the client uses.

## License

MIT © Plotisha Network Limited
