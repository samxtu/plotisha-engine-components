import { StrictMode, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { PlotishaMap } from "@plotisha/engine-react";

function App() {
  const map = useRef(null);
  const [lastEvent, setLastEvent] = useState("none");

  // Keep the config object stable (useMemo) so the map is not reconfigured on every render.
  const config = useMemo(
    () => ({
      apiKey: import.meta.env.VITE_PLOTISHA_KEY ?? "YOUR_PUBLISHABLE_KEY",
      project: import.meta.env.VITE_PLOTISHA_PROJECT ?? "kibaoni-chunya-mjini-chokaa-chunya-plots",
      details: { fields: ["price", "areaSize", "plotUsage", "location", "paymentTemplate"] },
      ctas: [
        { id: "buy", label: "I want this plot", action: { type: "inquiry", inquiryType: "PLOT_PURCHASE" } },
        { id: "visit", label: "Book a site visit", variant: "outline", action: { type: "inquiry", inquiryType: "SITE_VISIT" } },
        { id: "contact", label: "Contact us", variant: "ghost", action: { type: "event" }, showFor: ["AVAILABLE", "RESERVED"] },
      ],
    }),
    [],
  );

  return (
    <main style={{ maxWidth: 1000, margin: "0 auto", padding: "24px 16px" }}>
      <h1>Our plots</h1>
      <PlotishaMap
        ref={map}
        config={config}
        legend
        style={{ "--plotisha-height": "520px", "--plotisha-color-primary": "#1d4ed8", "--plotisha-radius": "14px" }}
        onReady={() => setLastEvent("plotisha-ready")}
        onPlotSelect={() => setLastEvent("plotisha-plot-select")}
        onCtaClick={(e) => setLastEvent(e.detail.ctaId === "contact" ? `contact: plot ${e.detail.plot.plotNumber}` : "plotisha-cta-click")}
        onInquirySuccess={() => setLastEvent("plotisha-inquiry-success")}
        onError={() => setLastEvent("plotisha-error")}
      />
      <p>
        Last event: <output id="last-event">{lastEvent}</output>
      </p>
      <button type="button" onClick={() => map.current?.fitProject()}>Show the whole project</button>
    </main>
  );
}

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
