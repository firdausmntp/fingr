import { createHash } from "node:crypto";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { extname, join, relative, resolve } from "node:path";

const ROOT = resolve(import.meta.dir, "..");
const DIST_DIR = join(ROOT, "dist");
const MAX_LINES = 350;
const EXPERIMENTS = [
  "hand-fx",
  "finger-drum-pad",
  "blink-flappy",
  "pinch-canvas",
  "hand-ninja",
  "sibi-alphabet",
  "air-theremin",
  "ninja-jutsu",
  "anime-face",
] as const;

function assertMaxLineCount(dir: string, maxLines: number): void {
  const checkedExts = new Set([".ts", ".js", ".css", ".html"]);
  const violations: string[] = [];

  function walk(current: string): void {
    for (const entry of readdirSync(current)) {
      if (entry === "node_modules" || entry === "dist" || entry === ".git") {
        continue;
      }
      const full = join(current, entry);
      const st = statSync(full);
      if (st.isDirectory()) {
        walk(full);
        continue;
      }
      const isRootAgents = full === join(ROOT, "AGENTS.md");
      if (!isRootAgents && !checkedExts.has(extname(entry))) {
        continue;
      }
      const text = readFileSync(full, "utf8");
      const lines = text.length === 0 ? 0 : text.split(/\r?\n/).length;
      if (lines > maxLines) {
        violations.push(`${relative(ROOT, full)} (${lines} baris)`);
      }
    }
  }

  walk(dir);
  if (violations.length > 0) {
    throw new Error(
      `File melebihi batas ${maxLines} baris:\n- ${violations.join("\n- ")}`,
    );
  }
}

assertMaxLineCount(ROOT, MAX_LINES);
console.log(`Pemeriksaan batas <= ${MAX_LINES} baris: LULUS.`);

console.log("Membersihkan direktori output GitHub Pages:", DIST_DIR);
rmSync(DIST_DIR, { recursive: true, force: true });
mkdirSync(DIST_DIR, { recursive: true });

for (const exp of EXPERIMENTS) {
  const expDir = join(ROOT, exp);
  console.log(`\n=== Building ${exp}/ ===`);

  const proc = Bun.spawnSync(["bun", "run", "build"], {
    cwd: expDir,
    stdout: "inherit",
    stderr: "inherit",
  });

  if (proc.exitCode !== 0) {
    throw new Error(`Build gagal untuk ${exp} dengan exit code ${proc.exitCode}`);
  }

  const expDist = join(expDir, "dist");
  if (!existsSync(expDist)) {
    throw new Error(`Folder dist tidak ditemukan di ${expDist}`);
  }

  const targetDir = join(DIST_DIR, exp);
  cpSync(expDist, targetDir, { recursive: true });

  const builtHtml = readFileSync(join(targetDir, "index.html"), "utf8");
  if (/(src|href)=["']\//.test(builtHtml)) {
    throw new Error(
      `Terdeteksi path root-absolute ("/...") di ${exp}/dist/index.html yang berisiko 404 pada subpath GitHub Pages.`,
    );
  }
}

cpSync(join(ROOT, "portal"), join(DIST_DIR, "portal"), { recursive: true });
cpSync(join(ROOT, "assets"), join(DIST_DIR, "assets"), { recursive: true });

// Stamp content hash onto root HTML, CSS @import, and ES module imports so browsers never serve stale portal files
const portalHashInput = createHash("sha256");
portalHashInput.update(readFileSync(join(ROOT, "index.html")));
for (const file of readdirSync(join(ROOT, "portal")).sort()) {
  portalHashInput.update(file);
  portalHashInput.update(readFileSync(join(ROOT, "portal", file)));
}
const ver = portalHashInput.digest("hex").slice(0, 8);

const distHtml = readFileSync(join(ROOT, "index.html"), "utf8")
  .replace("./assets/fonts/fonts.css", `./assets/fonts/fonts.css?v=${ver}`)
  .replace("./portal/studio.css", `./portal/studio.css?v=${ver}`)
  .replace("./portal/cards.css", `./portal/cards.css?v=${ver}`)
  .replace("./portal/studio.js", `./portal/studio.js?v=${ver}`);
writeFileSync(join(DIST_DIR, "index.html"), distHtml, "utf8");

const distStudioCssPath = join(DIST_DIR, "portal", "studio.css");
writeFileSync(
  distStudioCssPath,
  readFileSync(distStudioCssPath, "utf8").replace("./tokens.css", `./tokens.css?v=${ver}`),
  "utf8",
);

const distStudioJsPath = join(DIST_DIR, "portal", "studio.js");
writeFileSync(
  distStudioJsPath,
  readFileSync(distStudioJsPath, "utf8")
    .replace("./arcadeBgm.js", `./arcadeBgm.js?v=${ver}`)
    .replace("./attract.js", `./attract.js?v=${ver}`),
  "utf8",
);

const distAttractJsPath = join(DIST_DIR, "portal", "attract.js");
writeFileSync(
  distAttractJsPath,
  readFileSync(distAttractJsPath, "utf8")
    .replace("./attractExtra.js", `./attractExtra.js?v=${ver}`)
    .replace("./attractNinja.js", `./attractNinja.js?v=${ver}`)
    .replace("./attractScenes.js", `./attractScenes.js?v=${ver}`),
  "utf8",
);

writeFileSync(join(DIST_DIR, ".nojekyll"), "", "utf8");

console.log(`\nGitHub Pages bundle selesai dirakit di: ${DIST_DIR} (portal?v=${ver})`);
