import { readFileSync, writeFileSync, copyFileSync, cpSync } from "node:fs";
import { createHash } from "node:crypto";
const dst = process.argv[2];
const file = "CHRONOS-0.1.0-x64-setup.exe";
const src = process.argv[3] || "infrastructure/" + file;
const bytes = readFileSync(src),
  sha256 = createHash("sha256").update(bytes).digest("hex");
const meta = {
  file,
  version: "0.1.0",
  date: "21 December 2026",
  bytes: bytes.length,
  sha256,
  status:
    process.argv[4] ||
    "Unsigned, cross-compiled Windows preview. Package contents checked. Windows installation is still under test.",
};
cpSync("dist", dst, { recursive: true });
copyFileSync(src, dst + "/" + file);
writeFileSync(dst + "/release.json", JSON.stringify(meta, null, 2));
writeFileSync(dst + "/SHA256SUMS.txt", sha256 + "  " + file + "\n");
console.log(meta);
