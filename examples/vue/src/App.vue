<script setup>
import { ref } from "vue";

const lastEvent = ref("none");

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
  lastEvent.value = event.detail.ctaId === "contact" ? `contact: plot ${event.detail.plot.plotNumber}` : "plotisha-cta-click";
}
</script>

<template>
  <main style="max-width: 1000px; margin: 0 auto; padding: 24px 16px">
    <h1>Our plots</h1>
    <!-- .config passes the object as a property, not a string attribute -->
    <plotisha-map
      class="plots"
      legend
      :config.prop="config"
      @plotisha-ready="lastEvent = 'plotisha-ready'"
      @plotisha-plot-select="lastEvent = 'plotisha-plot-select'"
      @plotisha-cta-click="onCta"
      @plotisha-inquiry-success="lastEvent = 'plotisha-inquiry-success'"
      @plotisha-error="lastEvent = 'plotisha-error'"
    ></plotisha-map>
    <p>Last event: <output id="last-event">{{ lastEvent }}</output></p>
  </main>
</template>

<style>
.plots {
  --plotisha-height: 520px;
  --plotisha-color-primary: #1d4ed8;
  --plotisha-radius: 14px;
}
</style>
