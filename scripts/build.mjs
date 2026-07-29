import { mkdir } from "node:fs/promises";
import { build } from "esbuild";

await mkdir("dist", { recursive: true });
await build({
  entryPoints: ["src/token-usage-collector.mjs"],
  outfile: "dist/token-usage-collector.mjs",
  bundle: true,
  platform: "node",
  target: "node18",
  format: "esm",
  legalComments: "none",
});
