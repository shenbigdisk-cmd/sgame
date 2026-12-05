/**
 * Builds the game and folds everything — JS, CSS and the painted menu art —
 * into one self-contained HTML file at preview/index.html (same convention as
 * ../preview/index.html for the mech game).
 *
 *   npx tsx tools/build-preview.ts
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
execFileSync("npx", ["vite", "build"], { cwd: root, stdio: "inherit" });

const html = readFileSync(resolve(root, "dist/index.html"), "utf8");

// The bundle has no external assets: art is painted at runtime, so nothing to inline.

mkdirSync(resolve(root, "preview"), { recursive: true });
const out = resolve(root, "preview/index.html");
writeFileSync(out, html);
const kb = (statSync(out).size / 1024).toFixed(0);
console.log(`\npreview written: ${out} (${kb} kB, single file)`);
