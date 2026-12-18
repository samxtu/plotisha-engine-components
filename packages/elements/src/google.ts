/**
 * Opt-in Google Maps support. Import once, then use provider="google" with your
 * own Google Maps JavaScript API key:
 *
 *   import "@plotisha/engine-elements";
 *   import "@plotisha/engine-elements/google";
 *
 *   <plotisha-map provider="google" google-api-key="YOUR_GOOGLE_KEY" …>
 */
import { registerRenderer } from "./renderer";
import { googleRenderer } from "./renderers/google";

registerRenderer("google", googleRenderer);

export { googleRenderer };
