# @plotisha/engine-react

React components for [Plotisha Engine](https://plotisha.tech): `<PlotishaMap>` with typed props and events. They work with server rendering (Next.js App Router, Remix, Gatsby) without extra setup, because the map loads in the browser only.

```bash
npm install @plotisha/engine-react
```

```tsx
import { useMemo } from "react";
import { PlotishaMap, type PlotishaMapConfig } from "@plotisha/engine-react";

export function Plots() {
  const config = useMemo<PlotishaMapConfig>(
    () => ({
      apiKey: process.env.NEXT_PUBLIC_PLOTISHA_KEY!, // publishable key: pk_test_… / pk_live_…
      project: "kibaoni-chunya-mjini-chokaa-chunya-plots",
      ctas: [
        { id: "buy", label: "I want this plot", action: { type: "inquiry", inquiryType: "PLOT_PURCHASE" } },
        { id: "call", label: "Call us", variant: "outline", action: { type: "event" } },
      ],
    }),
    [],
  );

  return (
    <PlotishaMap
      config={config}
      legend
      style={{ "--plotisha-height": "520px", "--plotisha-color-primary": "#1d4ed8" } as React.CSSProperties}
      onPlotSelect={(e) => console.log("selected", e.detail.plot.plotNumber)}
      onCtaClick={(e) => e.detail.ctaId === "call" && openDialer()}
      onInquirySuccess={(e) => analytics.track("lead", { plot: e.detail.plot.id })}
    />
  );
}
```

Keep `config` stable with `useMemo`, or define it outside the component, so the map isn't reconfigured on every render.

## `<PlotishaMap>` props

| Prop | |
|---|---|
| `apiKey`, `project`, `endpoint` | Connection (or set them in `config`). |
| `config` | The full `PlotishaMapConfig`: CTAs, colours, fields, view and tiles. It wins over individual props. |
| `provider` | `"osm"` (default) or `"google"`. The Google renderer loads for you. |
| `googleApiKey`, `googleMapId` | For `provider="google"`. |
| `selectedPlot` | Plot id to select. |
| `detailsLayout` | `"auto"`, `"panel"`, `"sheet"`, `"none"`. |
| `legend`, `scrollWheelZoom` | Booleans. |
| `id`, `className`, `style` | Passed to the element. Theme with `--plotisha-*` CSS custom properties. |
| `onReady`, `onError`, `onPlotSelect`, `onPlotDeselect`, `onCtaClick`, `onInquirySubmit`, `onInquirySuccess`, `onInquiryError` | Event handlers. Each receives a `CustomEvent` with typed `detail`. |

A `ref` gives you the element and its methods: `selectPlot(id)`, `clearSelection()`, `fitProject()`, `refresh()` and `getState()`.

`<PlotishaPlotDetails for="map-id" />` and `<PlotishaLegend for="map-id" />` place the details and the legend outside the map. Use them with `detailsLayout="none"`.

See the [elements documentation](https://www.npmjs.com/package/@plotisha/engine-elements) for every config field, event, CSS property and error code.

## License

MIT © Plotisha Network Limited
