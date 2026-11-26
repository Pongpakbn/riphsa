// Writes public/wds-workspace.json: the manifest the workspace registry reads (see the design system repo,
// docs/architecture/11-workspace-registry.md). It merges the hand-written wds-workspace.config.json with facts
// read at build time: the INSTALLED @pongpakbn/* versions (never typed by hand), the commit and the build time,
// and the project block (11.14): declared stack versions, an allowlist of package.json scripts, env var NAMES
// from .env.example, and the docs that exist in the repository.
//
// The file is public. It carries names and prose only: no values, no secrets. The hub rejects a manifest that
// looks like it holds one, but do not rely on that.
//
// Runs as `prebuild`. It never fails the build: a problem here must not stop the app from deploying, so it
// prints a warning and leaves any earlier file alone.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";

const read = (file) => readFileSync(file, "utf8");
const readJson = (file) => JSON.parse(read(file));

const STACK = ["next", "react", "tailwindcss", "typescript", "vitest", "@playwright/test", "@supabase/supabase-js", "drizzle-orm", "@neondatabase/serverless"];
const COMMANDS = /^(dev|build|start|lint|typecheck|test|test:e2e|vendor:ds|db(:[a-z-]+)?)$/;
const DOC_FILES = ["README.md", "AGENTS.md", "CLAUDE.md", "DEPLOY.md", "DESIGN.md", "ARCHITECTURE_RULES.md", "handoff.md", "HANDOFF.md"];
const DOC_DIRS = ["docs", "docs/deployments"];

function markdownIn(dir) {
  return existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).filter((e) => e.isFile() && e.name.endsWith(".md")).map((e) => `${dir}/${e.name}`).sort() : [];
}

function projectBlock(config, pkg) {
  const hand = config.project ?? {};
  const deps = { ...pkg.dependencies, ...pkg.devDependencies };
  const stack = [
    ...(pkg.engines?.node ? [{ name: "node", version: pkg.engines.node }] : []),
    ...STACK.filter((name) => deps[name]).map((name) => ({ name, version: deps[name] })),
  ];
  const commands = Object.entries(pkg.scripts ?? {}).filter(([name]) => COMMANDS.test(name)).map(([name, command]) => ({ name, command }));

  const exampleFile = [".env.example", ".env.local.example"].find((f) => existsSync(f));
  const envVars = exampleFile
    ? [...read(exampleFile).matchAll(/^([A-Z][A-Z0-9_]*)=/gm)].map((m) => m[1]).map((name) => ({ name, ...(hand.envNotes?.[name] ? { note: hand.envNotes[name] } : {}) }))
    : [];

  const paths = [...DOC_FILES.filter((f) => existsSync(f)), ...DOC_DIRS.flatMap(markdownIn), ...(hand.docs ?? []).map((d) => d.path)];
  const titles = new Map((hand.docs ?? []).map((d) => [d.path, d.title]));
  // Case-insensitive file systems (Windows, macOS) report handoff.md and HANDOFF.md as the same file: keep the first.
  const seen = new Set();
  const unique = paths.filter((p) => existsSync(p) && !seen.has(p.toLowerCase()) && seen.add(p.toLowerCase()));
  const docs = unique.map((p) => ({ title: titles.get(p) ?? p.split("/").pop(), path: p }));

  return {
    ...(hand.lang ? { lang: hand.lang } : {}),
    ...(hand.summary ? { summary: hand.summary } : {}),
    ...(stack.length ? { stack } : {}),
    ...(commands.length ? { commands } : {}),
    ...(hand.gettingStarted?.length ? { gettingStarted: hand.gettingStarted } : {}),
    ...(hand.environments?.length ? { environments: hand.environments } : {}),
    ...(envVars.length ? { envVars } : {}),
    ...(hand.notes?.length ? { notes: hand.notes } : {}),
    ...(docs.length ? { docs } : {}),
  };
}

try {
  const config = readJson("wds-workspace.config.json");
  const pkg = readJson("package.json");
  const scope = "node_modules/@pongpakbn";
  const designSystem = {};
  for (const name of existsSync(scope) ? readdirSync(scope).sort() : []) {
    const file = `${scope}/${name}/package.json`;
    if (existsSync(file)) designSystem[`@pongpakbn/${name}`] = readJson(file).version;
  }
  if (Object.keys(designSystem).length === 0) throw new Error("no @pongpakbn/* package is installed");

  let commit = process.env.VERCEL_GIT_COMMIT_SHA;
  if (!commit) {
    try { commit = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(); } catch { /* not a git checkout */ }
  }

  const display = { ...config };
  delete display.appUrl;
  delete display.project;
  const project = projectBlock(config, pkg);
  const manifest = {
    manifestVersion: 1,
    ...display,
    links: { app: config.appUrl },
    designSystem,
    ...(Object.keys(project).length ? { project } : {}),
    builtAt: new Date().toISOString(),
    ...(commit ? { commit: commit.slice(0, 12) } : {}),
  };
  mkdirSync("public", { recursive: true });
  writeFileSync("public/wds-workspace.json", `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`wds-manifest: wrote public/wds-workspace.json (${Object.keys(designSystem).length} design-system packages, project block: ${Object.keys(project).join(", ") || "none"})`);
} catch (error) {
  console.warn(`wds-manifest: skipped (${error.message})`);
}
