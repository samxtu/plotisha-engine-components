import { CUSTOM_ELEMENTS_SCHEMA, Component, signal } from "@angular/core";
import type { PlotishaCtaClickDetail, PlotishaMapConfig } from "@plotisha/engine-elements";

// Replaced at build time ("define" in angular.json, or ng build --define).
declare const PLOTISHA_KEY: string;
declare const PLOTISHA_PROJECT: string;

@Component({
  selector: "app-root",
  // Lets Angular templates use <plotisha-map> and other Web Components.
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `
    <main style="max-width: 1000px; margin: 0 auto; padding: 24px 16px">
      <h1>Our plots</h1>
      <plotisha-map
        class="plots"
        legend
        [config]="config"
        (plotisha-ready)="lastEvent.set('plotisha-ready')"
        (plotisha-plot-select)="lastEvent.set('plotisha-plot-select')"
        (plotisha-cta-click)="onCta($event)"
        (plotisha-inquiry-success)="lastEvent.set('plotisha-inquiry-success')"
        (plotisha-error)="lastEvent.set('plotisha-error')"
      ></plotisha-map>
      <p>Last event: <output id="last-event">{{ lastEvent() }}</output></p>
    </main>
  `,
  styles: [
    `
      .plots {
        --plotisha-height: 520px;
        --plotisha-color-primary: #1d4ed8;
        --plotisha-radius: 14px;
      }
    `,
  ],
})
export class AppComponent {
  readonly lastEvent = signal("none");

  readonly config: PlotishaMapConfig = {
    apiKey: PLOTISHA_KEY,
    project: PLOTISHA_PROJECT,
    details: { fields: ["price", "areaSize", "plotUsage", "location", "paymentTemplate"] },
    ctas: [
      { id: "buy", label: "I want this plot", action: { type: "inquiry", inquiryType: "PLOT_PURCHASE" } },
      { id: "visit", label: "Book a site visit", variant: "outline", action: { type: "inquiry", inquiryType: "SITE_VISIT" } },
      { id: "contact", label: "Contact us", variant: "ghost", action: { type: "event" }, showFor: ["AVAILABLE", "RESERVED"] },
    ],
  };

  onCta(event: Event) {
    const detail = (event as CustomEvent<PlotishaCtaClickDetail>).detail;
    this.lastEvent.set(detail.ctaId === "contact" ? `contact: plot ${detail.plot.plotNumber}` : "plotisha-cta-click");
  }
}
