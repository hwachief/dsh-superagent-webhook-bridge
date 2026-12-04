import { build } from "esbuild";
import { readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
const declarations = spawnSync(process.execPath, ["node_modules/typescript/bin/tsc"], { stdio: "inherit" });
if (declarations.status !== 0) process.exit(declarations.status ?? 1);
await build({ entryPoints: readdirSync("src").filter(f => f.endsWith(".ts") && !f.endsWith(".d.ts")).map(f => `src/${f}`), outdir: "lib", format: "esm", platform: "node", sourcemap: true });
await build({ entryPoints: ["src/ui.tsx"], outfile: "lib/ui.js", bundle: true, format: "esm", platform: "browser", external: ["react", "react-dom"], jsx: "automatic", sourcemap: true });
await build({ entryPoints: readdirSync("scripts").filter(f => f.endsWith(".ts") && f !== "postinstall.ts").map(f => `scripts/${f}`), outdir: "dist/scripts", outExtension: { ".js": ".mjs" }, format: "esm", platform: "node" });
