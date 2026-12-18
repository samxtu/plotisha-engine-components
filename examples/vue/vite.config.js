import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";

export default defineConfig({
  plugins: [
    vue({
      // Tell Vue that <plotisha-…> tags are Web Components, not Vue components.
      template: { compilerOptions: { isCustomElement: (tag) => tag.startsWith("plotisha-") } },
    }),
  ],
});
