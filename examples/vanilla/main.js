import "@plotisha/engine-elements";

const map = document.getElementById("plots");
const lastEvent = document.getElementById("last-event");

map.config = {
  apiKey: import.meta.env.VITE_PLOTISHA_KEY ?? "YOUR_PUBLISHABLE_KEY",
  project: import.meta.env.VITE_PLOTISHA_PROJECT ?? "kibaoni-chunya-mjini-chokaa-chunya-plots",
  details: { fields: ["price", "areaSize", "plotUsage", "location", "paymentTemplate"] },
  ctas: [
    { id: "buy", label: "I want this plot", action: { type: "inquiry", inquiryType: "PLOT_PURCHASE" } },
    { id: "visit", label: "Book a site visit", variant: "outline", action: { type: "inquiry", inquiryType: "SITE_VISIT" } },
    { id: "contact", label: "Contact us", variant: "ghost", action: { type: "event" }, showFor: ["AVAILABLE", "RESERVED"] },
  ],
};

for (const name of ["plotisha-ready", "plotisha-plot-select", "plotisha-cta-click", "plotisha-inquiry-success", "plotisha-error"]) {
  map.addEventListener(name, () => (lastEvent.textContent = name));
}

// A CTA with action "event" is yours to handle, e.g. open your own contact form.
map.addEventListener("plotisha-cta-click", (event) => {
  if (event.detail.ctaId === "contact") {
    lastEvent.textContent = `contact: plot ${event.detail.plot.plotNumber}`;
  }
});
