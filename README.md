# Plotisha Engine components

Put an interactive map of your land plots on any website, in minutes, with the framework you already use.

[Plotisha Engine](https://plotisha.tech) is the GIS API behind land-plot websites: projects, plot boundaries, availability, prices and buyer inquiries. These packages turn it into ready-made UI:
- a map that draws every plot coloured by its state;
- plot details that open as a panel, or a bottom sheet on phones;
- calls to action that send inquiries straight to your team.

| Package | | |
|---|---|---|
| [`@plotisha/engine-elements`](packages/elements) | Web Components: `<plotisha-map>`, `<plotisha-plot-details>`, `<plotisha-legend>` | [![npm](https://img.shields.io/npm/v/@plotisha/engine-elements)](https://www.npmjs.com/package/@plotisha/engine-elements) |
| [`@plotisha/engine-react`](packages/react) | React components with typed props and events, safe for server rendering | [![npm](https://img.shields.io/npm/v/@plotisha/engine-react)](https://www.npmjs.com/package/@plotisha/engine-react) |
| [`@plotisha/engine-core`](packages/core) | Framework-independent client, state and CTA logic (no dependencies) | [![npm](https://img.shields.io/npm/v/@plotisha/engine-core)](https://www.npmjs.com/package/@plotisha/engine-core) |

## Quick start

1. Create a free account at [plotisha.tech](https://plotisha.tech/register) and copy your **publishable** key from the console (`pk_test_…`).
2. Add the map:

```html
<script type="module" src="https://cdn.jsdelivr.net/npm/@plotisha/engine-elements@0.1/dist/cdn/plotisha-engine.js"></script>

<plotisha-map
  api-key="pk_test_YOUR_PUBLISHABLE_KEY"
  project="kibaoni-chunya-mjini-chokaa-chunya-plots"
  legend
></plotisha-map>

<script type="module">
  const map = document.querySelector("plotisha-map");
  map.config = {
    ctas: [
      { id: "buy", label: "I want this plot", action: { type: "inquiry", inquiryType: "PLOT_PURCHASE" } },
      { id: "visit", label: "Book a site visit", variant: "outline", action: { type: "inquiry", inquiryType: "SITE_VISIT" } },
    ],
  };
  map.addEventListener("plotisha-inquiry-success", (e) => console.log("New lead", e.detail.inquiry.id));
</script>
```

Development keys can read Plotisha's shared demo project (`kibaoni-chunya-mjini-chokaa-chunya-plots`) until you add your own. Inquiries sent with them are test data, so no notifications go out.

With a bundler:

```bash
npm install @plotisha/engine-elements   # or @plotisha/engine-react
```

## How it fits together

```
Plotisha Engine API (GraphQL)  ←  @plotisha/engine-core  ←  @plotisha/engine-elements  ←  your site
                                   client · cache · state      <plotisha-map> (Lit + Leaflet)     HTML, Vue, Angular, Svelte
                                   CTA + inquiry logic         Google Maps (opt-in)               React via @plotisha/engine-react
```

- **One implementation.** Every framework uses the same Custom Elements. React gets a thin adapter because React 18 can't pass objects or listen to custom events on custom elements.
- **Keys.** A **publishable** key (`pk_`) can only read published projects and plots and submit inquiries, so it is safe in web pages. A `pk_live_` key only works from your website's origins. **Secret** keys (`pe_`) stay on your server.
- **Plot states** are the ones Plotisha Engine returns: `AVAILABLE`, `RESERVED` and `SOLD`.
- **CTAs.** The built-in form sends the three inquiry types (`GENERAL`, `PLOT_PURCHASE`, `SITE_VISIT`). A CTA with `{ type: "event" }` hands control to your page for anything else, such as your own form, WhatsApp or a checkout.

## Frameworks

Each example below is a complete app that CI tests from the packed packages:

| Framework | Example | Notes |
|---|---|---|
| HTML / vanilla JS | [`examples/vanilla`](examples/vanilla) | |
| React | [`examples/react`](examples/react) | `@plotisha/engine-react` |
| Vue 3 | [`examples/vue`](examples/vue) | `isCustomElement`, `:config.prop` |
| Angular | [`examples/angular`](examples/angular) | `CUSTOM_ELEMENTS_SCHEMA` |
| Svelte 5 | [`examples/svelte`](examples/svelte) | `{config}`, `onplotisha-…` |

Full reference: [`packages/elements/README.md`](packages/elements/README.md) and the docs at [plotisha.tech/docs](https://plotisha.tech/docs).

## AI coding agents

The [Plotisha Engine Agent Skill](https://github.com/samxtu/plotisha-engine-skill) teaches Claude Code, Codex and other agents to integrate the API and these components with the real names, which are checked against [`manifest.json`](manifest.json).

## Development

```bash
npm install
npm run build          # core → elements → react
npm test               # unit tests (Vitest)
npm run typecheck
npm run check:schema   # queries against schema/engine-schema.gql
npm run size           # CDN bundle size budget
npm run manifest       # regenerate manifest.json (public names)
npm run pack:all       # tarballs in .tarballs/
npm run examples:install && npx playwright test   # the five example apps in Chrome
```

`playground/index.html` is a page for trying the components against a real API. Serve the repository root and open it with `?key=pk_test_…&project=…`.

### Releasing

Releases are automatic. The three packages share one version (Changesets, `fixed`):

1. In your pull request, run `npm run changeset` and describe the change (patch, minor or major).
2. When it merges, the **Release** workflow opens a **Version packages** pull request that bumps versions and changelogs.
3. Merging that pull request publishes to npm with provenance, through npm Trusted Publishing (no npm token is stored), and pushes the git tags.

The fallback for maintainers is `scripts/publish.ps1`, which publishes from your machine and asks you to approve each package in the browser.

### Compatibility

| | |
|---|---|
| API | Plotisha Engine GraphQL (`schema/engine-schema.gql`). Changes are additive only. |
| Browsers | Current Chrome, Edge, Firefox and Safari (desktop and mobile). |
| Frameworks | React 18+, Vue 3, Angular 17+, Svelte 4/5. |
| Node.js (tooling) | 18+ (the Angular example needs 22.22+ or 24). |

## License

[MIT](LICENSE) © Plotisha Network Limited. Map data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors.
