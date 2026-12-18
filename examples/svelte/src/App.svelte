<script>
  let lastEvent = $state("none");

  const config = {
    apiKey: import.meta.env.VITE_PLOTISHA_KEY ?? "YOUR_PUBLISHABLE_KEY",
    project: import.meta.env.VITE_PLOTISHA_PROJECT ?? "kibaoni-chunya-mjini-chokaa-chunya-plots",
    details: { fields: ["price", "areaSize", "plotUsage", "location", "paymentTemplate"] },
    ctas: [
      { id: "buy", label: "I want this plot", action: { type: "inquiry", inquiryType: "PLOT_PURCHASE" } },
      { id: "visit", label: "Book a site visit", variant: "outline", action: { type: "inquiry", inquiryType: "SITE_VISIT" } },
      { id: "contact", label: "Contact us", variant: "ghost", action: { type: "event" }, showFor: ["AVAILABLE", "RESERVED"] },
    ],
  };

  function onCta(event) {
    lastEvent = event.detail.ctaId === "contact" ? `contact: plot ${event.detail.plot.plotNumber}` : "plotisha-cta-click";
  }
</script>

<main style="max-width: 1000px; margin: 0 auto; padding: 24px 16px">
  <h1>Our plots</h1>
  <!-- Svelte 5 sets objects as properties on custom elements and uses on<event-name> for events. -->
  <plotisha-map
    class="plots"
    legend
    {config}
    onplotisha-ready={() => (lastEvent = "plotisha-ready")}
    onplotisha-plot-select={() => (lastEvent = "plotisha-plot-select")}
    onplotisha-cta-click={onCta}
    onplotisha-inquiry-success={() => (lastEvent = "plotisha-inquiry-success")}
    onplotisha-error={() => (lastEvent = "plotisha-error")}
  ></plotisha-map>
  <p>Last event: <output id="last-event">{lastEvent}</output></p>
</main>

<style>
  .plots {
    --plotisha-height: 520px;
    --plotisha-color-primary: #1d4ed8;
    --plotisha-radius: 14px;
  }
</style>
