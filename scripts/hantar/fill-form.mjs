#!/usr/bin/env node
// Fills the slots of content/hantar/HANTAR.template.md from recorded sources and writes docs/hantar/HANTAR.md, the copy
// the manual lane reads, so no link or number in the form is typed by hand.
// - {repo_or_docs} / {socials}: the repository link only while `gh repo view <slug>` reports PUBLIC; otherwise the public docs
//   site (config/submission.json). A private repository link would show a judge a 404.
// - {outside_callers} / {count_block} / {count_date}: evidence/traction-base-sepolia.json (project wallets are never counted).
// - {fill_note}: the count date and the repository visibility used, so tests can rebuild the file from the same inputs.
// - {top_posts} / {submission_post_url}: evidence/build-in-public.json (a copy of the manual lane's posting records).
// Personal slots ({legal_name}, {telegram_handle}) are left for the person filling the form.
// Usage: node scripts/hantar/fill-form.mjs [--visibility PUBLIC|PRIVATE] [--out FILE|-]   (default out: docs/hantar/HANTAR.md)
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const ROOT = new URL("../../", import.meta.url);
const readJson = (p) => JSON.parse(readFileSync(new URL(p, ROOT), "utf8"));

export function linkValues(visibility, cfg) {
  const isPublic = visibility === "PUBLIC";
  return {
    repoOrDocs: isPublic ? cfg.repoUrl : cfg.docsUrl,
    socials: [...cfg.socials, ...(isPublic ? [cfg.repoUrl] : [])].join(" · "),
    sourceTail: isPublic ? ` · ${cfg.repoUrl}` : "",
  };
}

export const TEMPLATE = "content/hantar/HANTAR.template.md";
export const OUTPUT = "docs/hantar/HANTAR.md";

export function countDate(measuredAt) {
  return new Date(measuredAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

export function fillNote(visibility, traction) {
  const vis = visibility === "PUBLIC" ? "PUBLIC" : "PRIVATE";
  return (
    `Filled on ${countDate(traction.measuredAt)} by \`scripts/hantar/fill-form.mjs\` from \`${TEMPLATE}\` and the records in ` +
    `\`evidence/\` (repository visibility at fill time: ${vis}). Edit the template, then run the script again.`
  );
}

export function fillForm(template, { visibility, cfg, traction, bip }) {
  const links = linkValues(visibility, cfg);
  const posts = [...bip.buildInPublic]
    .sort((a, b) => (a.sentAt < b.sentAt ? 1 : -1))
    .slice(0, cfg.topPostsMax)
    .map((p) => p.url);
  let out = template
    .replace(" · {repo_or_docs}\n```", `${links.sourceTail}\n\`\`\``)
    .replaceAll("{repo_or_docs}", links.repoOrDocs)
    .replaceAll("{socials}", links.socials)
    .replaceAll("{outside_callers}", String(traction.outsideCallers))
    .replaceAll("{count_block}", traction.block.toLocaleString("en-US"))
    .replaceAll("{count_date}", countDate(traction.measuredAt))
    .replace("{fill_note}", fillNote(visibility, traction));
  if (posts.length) out = out.replace("\n{top_posts}\n", `\n${posts.join("\n")}\n`);
  if (bip.submissionPost) out = out.replace("\n{submission_post_url}\n", `\n${bip.submissionPost.url}\n`);
  return out;
}

export function repoVisibility(slug) {
  return execFileSync("gh", ["repo", "view", slug, "--json", "visibility", "-q", ".visibility"], { encoding: "utf8" }).trim();
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const arg = (k) => (process.argv.includes(k) ? process.argv[process.argv.indexOf(k) + 1] : undefined);
  const cfg = readJson("config/submission.json");
  const visibility = arg("--visibility") ?? repoVisibility(cfg.repoSlug);
  const text = fillForm(readFileSync(new URL(TEMPLATE, ROOT), "utf8"), {
    visibility,
    cfg,
    traction: readJson("evidence/traction-base-sepolia.json"),
    bip: readJson("evidence/build-in-public.json"),
  });
  const out = arg("--out") ?? fileURLToPath(new URL(OUTPUT, ROOT));
  if (out === "-") process.stdout.write(text);
  else writeFileSync(out, text);
  console.error(`fill-form: repo ${visibility}; GitHub field = ${linkValues(visibility, cfg).repoOrDocs}`);
}
