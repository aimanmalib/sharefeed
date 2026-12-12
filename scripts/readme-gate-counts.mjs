#!/usr/bin/env node
// Writes the counts of evidence/gate-run.json into README.md, README.ms.md (badge, Tests table, Ujian paragraph) and
// the form template content/hantar/HANTAR.template.md («N Solidity tests», «N TypeScript tests»).
// Usage: node scripts/readme-gate-counts.mjs   — then tests/readme-sources.test.ts checks the result.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const g = JSON.parse(readFileSync(`${root}evidence/gate-run.json`, "utf8"));

export function applyGate(text, gate) {
  return text
    .replace(/badge\/(tests|ujian)-\d+%20vitest%20%C2%B7%20\d+%20forge/, `badge/$1-${gate.vitest.tests}%20vitest%20%C2%B7%20${gate.forge.tests}%20forge`)
    .replace(/alt="(Tests|Ujian): \d+ vitest, \d+ forge"/, `alt="$1: ${gate.vitest.tests} vitest, ${gate.forge.tests} forge"`)
    .replace(/\(run `[\w]+`, [^)]*\)/, `(run \`${gate.run}\`, ${new Date(gate.date).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })})`)
    .replace(/\(larian `[\w]+`\)/, `(larian \`${gate.run}\`)`)
    .replace(/\| vitest \| \d+ tests in \d+ files/, `| vitest | ${gate.vitest.tests} tests in ${gate.vitest.files} files`)
    .replace(/\| forge \| \d+ tests in \d+ suites/, `| forge | ${gate.forge.tests} tests in ${gate.forge.suites} suites`)
    .replace(/(Playwright[^|\n]*\| )\d+ passed/, `$1${gate.playwright.passed} passed`)
    .replace(/vitest \d+ ujian dalam \d+ fail/, `vitest ${gate.vitest.tests} ujian dalam ${gate.vitest.files} fail`)
    .replace(/forge \d+ ujian dalam(\s+)\d+ suite/, `forge ${gate.forge.tests} ujian dalam$1${gate.forge.suites} suite`)
    .replace(/Playwright \d+ lulus/, `Playwright ${gate.playwright.passed} lulus`)
    .replace(/\b\d+ Solidity tests/g, `${gate.forge.tests} Solidity tests`)
    .replace(/\b\d+ TypeScript tests/g, `${gate.vitest.tests} TypeScript tests`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const f of ["README.md", "README.ms.md", "content/hantar/HANTAR.template.md"]) {
    const p = `${root}${f}`;
    writeFileSync(p, applyGate(readFileSync(p, "utf8"), g));
  }
}
