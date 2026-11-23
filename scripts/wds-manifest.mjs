// Writes public/wds-workspace.json: the manifest the workspace registry reads (see the design system repo,
// docs/architecture/11-workspace-registry.md). It merges the hand-written wds-workspace.config.json with facts
// read at build time: the INSTALLED @pongpakbn/* versions (never typed by hand), the commit and the build time.
//
// Runs as `prebuild`. It never fails the build: a problem here must not stop the app from deploying, so it
// prints a warning and leaves any earlier file alone.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";

try {
  const config = JSON.parse(readFileSync("wds-workspace.config.json", "utf8"));
  const scope = "node_modules/@pongpakbn";
  const designSystem = {};
  for (const name of existsSync(scope) ? readdirSync(scope).sort() : []) {
    const file = `${scope}/${name}/package.json`;
    if (existsSync(file)) designSystem[`@pongpakbn/${name}`] = JSON.parse(readFileSync(file, "utf8")).version;
  }
  if (Object.keys(designSystem).length === 0) throw new Error("no @pongpakbn/* package is installed");

  let commit = process.env.VERCEL_GIT_COMMIT_SHA;
  if (!commit) {
    try { commit = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(); } catch { /* not a git checkout */ }
  }

  const { appUrl, ...display } = config;
  const manifest = {
    manifestVersion: 1,
    ...display,
    links: { app: appUrl },
    designSystem,
    builtAt: new Date().toISOString(),
    ...(commit ? { commit: commit.slice(0, 12) } : {}),
  };
  mkdirSync("public", { recursive: true });
  writeFileSync("public/wds-workspace.json", `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`wds-manifest: wrote public/wds-workspace.json (${Object.keys(designSystem).length} design-system packages)`);
} catch (error) {
  console.warn(`wds-manifest: skipped (${error.message})`);
}
