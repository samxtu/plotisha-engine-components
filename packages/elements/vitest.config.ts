import { defineConfig } from "vitest/config";

export default defineConfig({
  test: { environment: "happy-dom" },
  assetsInclude: [],
  plugins: [
    {
      name: "css-as-text",
      transform(code, id) {
        if (id.endsWith(".css")) return { code: `export default ${JSON.stringify(code)};`, map: null };
      },
    },
  ],
});
