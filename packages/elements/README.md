# @plotisha/engine-elements

Web Components for [Plotisha Engine](https://plotisha.tech). They put an interactive map of your land plots on any website, show a plot's details when a visitor taps it, and turn interest into inquiries.

- **One map for every stack.** Standard Custom Elements work in plain HTML, React, Vue, Angular and Svelte.
- **Mobile first.** The details open as a panel on wide containers and as a bottom sheet on phones. Touch targets are at least 44 px, and plots are drawn on a canvas so even large estates stay fast.
- **Accessible.** Visitors can browse plots with the keyboard, focus moves to the right place, a screen reader announces changes, and colour is never the only cue. The components pass an axe-core scan.
- **Yours to style.** CSS custom properties and `::part()` cover colours, typography, spacing and corner radius. Plot colours are configurable too.
- **OpenStreetMap by default.** Use your own tiles, or Google Maps with your own Google key.

```html
<script type="module" src="https://cdn.jsdelivr.net/npm/@plotisha/engine-elements@0.1/dist/cdn/plotisha-engine.js"></script>

<plotisha-map
  api-key="pk_test_YOUR_PUBLISHABLE_KEY"
  project="kibaoni-chunya-mjini-chokaa-chunya-plots"
  legend
></plotisha-map>
```

## Contents

- [Install](#install)
- [Keys](#keys)
- [`<plotisha-map>`](#plotisha-map)
- [Calls to action](#calls-to-action)
- [Events](#events)
- [Methods](#methods)
- [Theming](#theming)
- [Plot details placed elsewhere](#plot-details-placed-elsewhere)
- [Google Maps](#google-maps)
- [Frameworks](#frameworks)
- [Troubleshooting](#troubleshooting)

## Install

```bash
npm install @plotisha/engine-elements
```

```js
import "@plotisha/engine-elements"; // registers <plotisha-map> and friends
```

Without a bundler, use the single-file build from a CDN:

```html
<script type="module" src="https://cdn.jsdelivr.net/npm/@plotisha/engine-elements@0.1/dist/cdn/plotisha-engine.js"></script>
```

The package includes Lit, Leaflet and `@plotisha/engine-core`. The CDN file is about 74 kB gzipped.

## Keys

Use a **publishable** key in web pages:
- `pk_test_…` while you build. It reads your projects plus Plotisha's shared demo project, and inquiries sent with it are test data.
- `pk_live_…` on your live site. It only works from the website origins you add in the [plotisha.tech console](https://plotisha.tech/console).

A publishable key can read published projects and plots and submit inquiries, nothing else, so it is safe in page source.

Never put a **secret** key (`pe_test_…` / `pe_live_…`) in a web page. Secret keys can change your data; keep them on your server. If you pass one by mistake, the component logs a warning.

## `<plotisha-map>`

Simple settings work as attributes. The full configuration is the `config` property (a `PlotishaMapConfig` object), and its values win over attributes.

| Attribute | Property | Default | |
|---|---|---|---|
| `api-key` | `apiKey` | | Publishable key. |
| `project` | `project` | | Project id or slug. |
| `endpoint` | `endpoint` | `https://api.plotisha.tech/engine/graphql` | |
| `provider` | `provider` | `osm` | `osm` or `google` (see [Google Maps](#google-maps)). |
| `legend` | `legend` | `false` | Show the status legend with counts. |
| `selected-plot` | `selectedPlot` | | Plot id to select. |
| `selectable` | `selectable` | `all` | `all` or `available` (others are dimmed and cannot be opened). |
| `details-layout` | `detailsLayout` | `auto` | `auto` (panel ≥ 640 px wide, bottom sheet below), `panel`, `sheet`, `none`. |
| `details-fields` | `detailsFields` | | Comma-separated [detail fields](#detail-fields). |
| `tile-url` | `tileUrl` | OpenStreetMap | XYZ tile URL (http or https) for your own tile provider. |
| `tile-attribution` | `tileAttribution` | | Attribution for `tile-url`: text and http(s) links are kept, other HTML is removed. |
| `google-api-key` | `googleApiKey` | | Your Google Maps JavaScript API key. |
| `google-map-id` | `googleMapId` | | Optional Google Map ID. |
| `scroll-wheel-zoom` | `scrollWheelZoom` | `false` | Zoom with the mouse wheel. |
| `status-colors` | `statusColors` | | JSON, e.g. `{"AVAILABLE":"#16a34a"}`. |
| `ctas` | `ctas` | | JSON array of [CTAs](#calls-to-action). |
| `currency` | `currency` | `TZS` | Shown with prices. Engine prices are in TZS. |
| `locale` | `locale` | `en-TZ` | Number formatting. |

### `config`

```ts
interface PlotishaMapConfig {
  apiKey?: string;
  project?: string;
  endpoint?: string;
  provider?: "osm" | "google";
  tiles?: { url: string; attribution: string; maxZoom?: number; subdomains?: string };
  google?: { apiKey: string; mapId?: string; mapType?: "roadmap" | "satellite" | "hybrid" | "terrain" };
  view?: {
    fit?: "project" | "plots" | "none"; // default "project"
    padding?: number;                   // px, default 24
    center?: [number, number];          // [lat, lng] when fit is "none"
    zoom?: number; minZoom?: number; maxZoom?: number;
    scrollWheelZoom?: boolean;
    focusZoom?: number;                 // zoom limit when a plot is selected
  };
  statusColors?: { AVAILABLE?: string; RESERVED?: string; SOLD?: string };
  statusLabels?: { AVAILABLE?: string; RESERVED?: string; SOLD?: string };
  selectable?: "all" | "available";
  selectedPlot?: string;
  details?: {
    layout?: "auto" | "panel" | "sheet" | "none";
    fields?: DetailField[];
    showImages?: boolean; // default true
    currency?: string;
    locale?: string;
  };
  ctas?: CtaConfig[];
  legend?: boolean;
}
```

### Plot states

Plots take their state from Plotisha Engine: `AVAILABLE`, `RESERVED` or `SOLD`. The default colours are `#10b981`, `#f59e0b` and `#f43f5e`. Change them with `statusColors`, the `--plotisha-status-*` CSS properties, or rename them with `statusLabels`.

### Detail fields

`plotNumber`, `blockNumber`, `status`, `price`, `areaSize`, `calculatedAreaSize`, `plotUsage`, `location`, `project`, `paymentTemplate`, `images`.

The title ("Plot 12, Block A") and status are always shown. The default fields are `images`, `price`, `areaSize`, `plotUsage`, `location` and `paymentTemplate`, in that order.

## Calls to action

CTAs are buttons in the plot details. Each one has an action:

| `action.type` | What happens |
|---|---|
| `inquiry` | Opens the built-in form and sends `engineSubmitInquiry` with the selected plot. `inquiryType` is `GENERAL`, `PLOT_PURCHASE` or `SITE_VISIT` (which asks for a visit date). |
| `event` | Nothing built in: listen for `plotisha-cta-click` and run your own flow (your form, WhatsApp, a checkout). |
| `link` | Opens `href` (an http(s), `mailto:`, `tel:` or relative URL; `javascript:` and `data:` links are refused). `{plotId}`, `{plotNumber}`, `{blockNumber}`, `{projectId}` and `{projectSlug}` are filled in. CTA `color` and `textColor` must be CSS colours. |

```js
map.config = {
  apiKey: "pk_test_…",
  project: "your-project-slug",
  ctas: [
    { id: "buy", label: "I want this plot", action: { type: "inquiry", inquiryType: "PLOT_PURCHASE" } },
    { id: "visit", label: "Book a site visit", variant: "outline", action: { type: "inquiry", inquiryType: "SITE_VISIT" } },
    { id: "whatsapp", label: "WhatsApp us", variant: "ghost", color: "#25d366",
      action: { type: "link", href: "https://wa.me/255700000000?text=Plot%20{plotNumber}", target: "_blank" } },
    { id: "own-form", label: "Ask a question", action: { type: "event" }, showFor: ["AVAILABLE", "RESERVED"] },
  ],
};
```

| `CtaConfig` field | |
|---|---|
| `id` | Stable id, returned in every event. Required. |
| `label` | Button text. Required. |
| `action` | See above. Inquiry actions also take `fields` (`email`, `message`, `preferredVisitDate`; default `["email","message"]`), `referralCode` and `successMessage`. |
| `variant` | `primary` (default), `secondary`, `outline`, `ghost`. |
| `color`, `textColor` | Any CSS colour. |
| `showFor` | Plot states that show the button. Default `["AVAILABLE"]`. |
| `order` | Lower comes first. Default: position in the array. |
| `hidden` | Hide without removing. |

The built-in form:
- checks name, phone, email and visit date with the same rules as the API;
- disables itself while sending, and a double click sends one request;
- shows the API's field errors next to the fields.

If the same phone number sends the same request within 10 minutes, the API returns the original inquiry, so nothing is duplicated.

## Events

All events bubble and cross shadow roots. Listen on the element or any ancestor.

| Event | `detail` | Cancelable |
|---|---|---|
| `plotisha-ready` | `{ project, counts }` | |
| `plotisha-error` | `{ code, message, error }` | |
| `plotisha-plot-select` | `{ plotId, plot }` | yes: stops the selection |
| `plotisha-plot-deselect` | `{ plotId }` | |
| `plotisha-cta-click` | `{ ctaId, cta, plot }` | yes: stops the built-in form or link |
| `plotisha-inquiry-submit` | `{ ctaId, plot, input }` | yes: send `input` yourself |
| `plotisha-inquiry-success` | `{ ctaId, plot, inquiry }` | |
| `plotisha-inquiry-error` | `{ ctaId, plot, error, fieldErrors }` | |

`plot` holds the map's plot fields (`id`, `plotNumber`, `blockNumber`, `status`, `price`, `areaSize`, `plotUsage`) plus `details`: the full `enginePlot` record once it has loaded, `null` before.

```js
map.addEventListener("plotisha-cta-click", (event) => {
  if (event.detail.ctaId === "own-form") openMyForm(event.detail.plot);
});
```

Error codes: `ENGINE_KEY_INVALID`, `ENGINE_KEY_EXPIRED`, `ENGINE_COMPANY_INACTIVE`, `ENGINE_ORIGIN_NOT_ALLOWED`, `ENGINE_OPERATION_NOT_ALLOWED`, `ENGINE_RATE_LIMITED`, `BAD_USER_INPUT`, `NOT_FOUND`, `VALIDATION_FAILED`, `NETWORK_ERROR`, `TIMEOUT`, `CONFIG_INVALID`, `UNKNOWN`.

## Methods

| Method | |
|---|---|
| `selectPlot(id)` | Select a plot (same rules and events as a tap). |
| `clearSelection()` | Close the details. |
| `fitProject()` | Fit the map to the project. |
| `refresh()` | Reload from the API, bypassing the cache. |
| `getState()` | Load status, project, plots, counts, selection and details. |

## Theming

Set CSS custom properties on the element or an ancestor:

```css
plotisha-map {
  --plotisha-height: 560px;
  --plotisha-color-primary: #1d4ed8;
  --plotisha-radius: 8px;
  --plotisha-font-family: "Inter", sans-serif;
  --plotisha-status-available: #16a34a;
}
```

| Property | Default |
|---|---|
| `--plotisha-height` | `480px` |
| `--plotisha-color-primary` / `--plotisha-color-on-primary` | `#047857` / `#ffffff` |
| `--plotisha-color-secondary` / `--plotisha-color-on-secondary` | `#1e293b` / `#ffffff` |
| `--plotisha-status-available` / `-reserved` / `-sold` | `#10b981` / `#f59e0b` / `#f43f5e` |
| `--plotisha-plot-opacity` | `0.6` |
| `--plotisha-plot-stroke` | `#ffffff` |
| `--plotisha-selected-stroke` / `--plotisha-selected-width` | `#0f172a` / `3` |
| `--plotisha-hover-stroke` | `#0f172a` |
| `--plotisha-dimmed-opacity` | `0.15` |
| `--plotisha-boundary-color` | `#0284c7` |
| `--plotisha-font-family` / `--plotisha-font-size` | `system-ui` / `14px` |
| `--plotisha-radius` | `12px` (panels, inputs; also the map corners) |
| `--plotisha-map-radius` | value of `--plotisha-radius` |
| `--plotisha-space` | `16px` |
| `--plotisha-panel-bg` / `--plotisha-panel-text` / `--plotisha-panel-muted` | `#ffffff` / `#0f172a` / `#475569` |
| `--plotisha-panel-border` / `--plotisha-panel-shadow` / `--plotisha-panel-width` | |
| `--plotisha-cta-radius` | `10px` (CTA buttons; not derived from `--plotisha-radius`) |
| `--plotisha-sheet-max-height` | `72%` |
| `--plotisha-focus-ring` | `#2563eb` |
| `--plotisha-color-error` / `--plotisha-color-success` | `#b91c1c` / `#047857` |
| `--plotisha-input-bg` | `#ffffff` |

For deeper changes, style the parts:
- `<plotisha-map>`: `frame`, `map`, `details` and `overlay`.
- Inside the details: `panel`, `title`, `status`, `images`, `field`, `cta`, `cta-primary`, `cta-secondary` and `close`.

Animations respect `prefers-reduced-motion`.

## Plot details placed elsewhere

```html
<plotisha-map id="plots" details-layout="none" api-key="pk_test_…" project="your-project"></plotisha-map>
<aside>
  <plotisha-plot-details for="plots"></plotisha-plot-details>
  <plotisha-legend for="plots"></plotisha-legend>
</aside>
```

## Google Maps

```js
import "@plotisha/engine-elements";
import "@plotisha/engine-elements/google";
```

```html
<plotisha-map provider="google" google-api-key="YOUR_GOOGLE_MAPS_KEY" api-key="pk_live_…" project="your-project"></plotisha-map>
```

The Google Maps JavaScript API loads only when you use `provider="google"`, always with **your** Google key, so you control its billing and referrer limits.

From a CDN, use `dist/cdn/plotisha-engine-google.js` instead of `plotisha-engine.js`.

## Frameworks

| | |
|---|---|
| HTML / vanilla JS | Use the element directly. Set `config` from a script. |
| React | Use [`@plotisha/engine-react`](https://www.npmjs.com/package/@plotisha/engine-react) for typed props and events, and safe server rendering. |
| Vue 3 | Set `isCustomElement: (tag) => tag.startsWith("plotisha-")`. Bind `:config.prop="config"` and `@plotisha-plot-select="…"`. |
| Angular | Add `schemas: [CUSTOM_ELEMENTS_SCHEMA]`. Bind `[config]="config"` and `(plotisha-plot-select)="…"`. |
| Svelte 5 | Use `<plotisha-map {config} onplotisha-plot-select={…}>`. |

Server rendering (Next.js, Nuxt, SvelteKit, Angular SSR): Leaflet needs a browser, so import the elements on the client only (a dynamic `import()` in an effect or `onMount`).

Working examples for all five live in [`examples/`](https://github.com/samxtu/plotisha-engine-components/tree/main/examples).

## Troubleshooting

| Symptom | Fix |
|---|---|
| "Set the api-key … and project" | Both are required. |
| `ENGINE_ORIGIN_NOT_ALLOWED` | A `pk_live_` key only works from your website's origins. Add the origin in the console under **Website**. |
| `ENGINE_KEY_EXPIRED` | Your trial or paid period ended. Request production access in the console. Development keys never expire. |
| `ENGINE_OPERATION_NOT_ALLOWED` | You called a write operation with a publishable key. Do it from your server with a secret key. |
| The map is a grey box | The element has no height. Set `--plotisha-height` or give it a height. |
| `provider="google"` error | Import `@plotisha/engine-elements/google` and set `google-api-key`. |
| Plots show but the tiles don't | Check your tile URL and the provider's referrer rules. The public OpenStreetMap tile server is for light use; busy sites should use their own tile provider (`tile-url`). |

## License

MIT © Plotisha Network Limited
