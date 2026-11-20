// Packs the design system packages into vendor/ as tarballs (the app installs them
// as file: dependencies, so there is no registry or token).
//
//   npm run vendor:ds -- ../wds-workspace/workspace-design-system
//
// Run it from the app root, then update the versions in package.json
// (file:vendor/pongpakbn-<name>-<version>.tgz) if the version changed, run
// `npm install`, and commit vendor/ and the lockfile.
import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, rmSync } from "node:fs";
import path from "node:path";

const source = process.argv[2];
if (!source) {
  console.error("usage: npm run vendor:ds -- <path to workspace-design-system>");
  process.exit(1);
}

const vendor = path.resolve("vendor");
mkdirSync(vendor, { recursive: true });
for (const file of readdirSync(vendor)) {
  if (file.startsWith("pongpakbn-") && file.endsWith(".tgz")) rmSync(path.join(vendor, file));
}

for (const name of ["tokens", "ui", "icons", "fonts"]) {
  const dir = path.resolve(source, "packages", name);
  const out = execFileSync("npm", ["pack", "--pack-destination", vendor], {
    cwd: dir,
    encoding: "utf8",
    shell: process.platform === "win32",
  });
  console.log(`${name}: ${out.trim().split("\n").pop()}`);
}
