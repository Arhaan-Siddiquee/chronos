import {
  ZipWriter,
  Uint8ArrayWriter,
  TextReader,
} from "@zip.js/zip.js/index-native.js";
import { loadEngine } from "../apps/web/engine.mjs";
import { readFileSync, writeFileSync } from "node:fs";
import { build } from "esbuild";
import { mkdirSync, copyFileSync, rmSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
if (!process.argv.includes("--ui"))
  execFileSync(
    "cargo",
    [
      "build",
      "--locked",
      "-p",
      "chronos-engine",
      "--target",
      "wasm32-unknown-unknown",
      "--release",
    ],
    { stdio: "inherit" },
  );
rmSync("dist", { recursive: true, force: true });
mkdirSync("dist");
for (let file of ["index.html", "mark.svg"])
  copyFileSync("apps/web/" + file, "dist/" + file);
for (let [name, folder] of [
  ["Inter", "@fontsource-variable/inter"],
  ["Grotesk", "@fontsource-variable/space-grotesk"],
  ["Mono", "@fontsource/ibm-plex-mono"],
]) {
  let path = "node_modules/" + folder + "/LICENSE";
  if (existsSync(path)) copyFileSync(path, "dist/" + name + "-LICENSE.txt");
}
copyFileSync(
  "target/wasm32-unknown-unknown/release/chronos_engine.wasm",
  "dist/engine.wasm",
);
const simulate = await loadEngine(readFileSync("dist/engine.wasm"));
const { config } = simulate({ mode: "examples" })[0];
const { events } = simulate({ config });
writeFileSync(
  "dist/preview.json",
  JSON.stringify({
    config,
    events: events.map(({ from, to, at, label, clock, state }) => ({
      from,
      to,
      at,
      label,
      clock,
      state,
    })),
  }),
);
for (const [file, out] of [
  ["examples/duplicate-debit.chronos", "duplicate-debit.chronos"],
  ["docs/CHRONOS-Quickstart.pdf", "CHRONOS-Quickstart.pdf"],
  ["infrastructure/release.json", "release.json"],
])
  copyFileSync(file, "dist/" + out);
await build({
  entryPoints: ["apps/web/app.tsx", "apps/web/worker.ts"],
  outdir: "dist",
  bundle: true,
  minify: true,
  format: "esm",
  target: "es2022",
  loader: { ".woff2": "file" },
  assetNames: "fonts/[name]",
  jsx: "automatic",
  define: {
    CHRONOS_API: JSON.stringify(
      process.env.CHRONOS_API || "https://chronos-raft-api.onrender.com",
    ),
    "process.env.NODE_ENV": '"production"',
  },
});

const zip = new ZipWriter(new Uint8ArrayWriter(), { useWebWorkers: false });
for (const file of [
  "checkout.ts",
  "checkout.test.ts",
  "money.ts",
  "package.json",
]) {
  await zip.add(
    "checkout/" + file,
    new TextReader(readFileSync("examples/checkout/" + file, "utf8")),
  );
}
writeFileSync("dist/checkout.zip", await zip.close());
await build({
  entryPoints: ["apps/web/repository-worker.mjs"],
  bundle: true,
  outdir: "dist",
  format: "esm",
  target: "es2022",
  minify: true,
  external: ["fs"],
  platform: "browser",
  define: { "process.env.NODE_ENV": '"production"' },
});
