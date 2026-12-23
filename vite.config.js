import { defineConfig } from "vite";

/** Fold the bundle into index.html so the finished piece is one file that opens with a double click (file:// blocks module files). */
const singleFile = {
  name: "single-file", enforce: "post",
  generateBundle(_, bundle) {
    const html = bundle["index.html"];
    for (const [name, chunk] of Object.entries(bundle)) if (chunk.type === "chunk") {
      const tag = new RegExp(`<script[^>]*src="[^"]*${name.split("/").pop()}"[^>]*></script>`);
      if (!tag.test(html.source)) throw new Error(`single-file: no script tag for ${name}`);
      html.source = html.source.replace(tag, "").replace("</body>", () => `<script type="module">${chunk.code.replaceAll("</script", "<\\/script")}</script>\n</body>`); delete bundle[name];
    }
  },
};
export default defineConfig({ base: "./", plugins: [singleFile], build: { chunkSizeWarningLimit: 900, modulePreload: false } });
