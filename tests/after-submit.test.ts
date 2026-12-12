// P8: the post-submission lines in both READMEs come from records, not typing.
// - the submission time and track come from evidence/submission.json (copied from the manual lane's log);
// - the re-count after submission quotes evidence/traction-base-sepolia-after-submit.json, and project wallets stay out.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const sub = JSON.parse(read("evidence/submission.json"));
const after = JSON.parse(read(sub.outsideCountAfterSubmit));
const cfg = JSON.parse(read("config/sharefeed.json"));
const bip = JSON.parse(read("evidence/build-in-public.json"));
const readmes = { "README.md": read("README.md"), "README.ms.md": read("README.ms.md") };

const hhmm = (iso: string) => iso.slice(11, 16);

describe("after submission", () => {
  it("the submission record names the current submission post", () => {
    expect(sub.submissionPost).toBe(bip.submissionPost.url);
  });
  it("the re-count leaves project wallets out and is newer than the submission", () => {
    const project = JSON.stringify(cfg.sepoliaDemo.projectWallets).toLowerCase();
    for (const a of after.outsideCallerAddresses) expect(project).not.toContain(a.toLowerCase());
    expect(after.outsideCallers).toBe(after.outsideCallerAddresses.length);
    expect(Date.parse(after.measuredAt)).toBeGreaterThan(Date.parse(sub.submittedAt));
  });
  for (const [name, text] of Object.entries(readmes)) {
    it(`${name}: quotes the submission time, track and re-count from the records`, () => {
      expect(text).toContain(`${hhmm(sub.submittedAt)} UTC`);
      expect(text).toContain(sub.track);
      expect(text).toContain("evidence/submission.json");
      const para = text.split("**Traction, 50 %")[1]?.split("\n\n")[0] ?? "";
      expect(para).toContain(Number(after.block).toLocaleString("en-US"));
      expect(para).toContain(`**${after.outsideCallers}**`);
      expect(para).toContain(`${hhmm(after.measuredAt)} UTC`);
    });
  }
  it("sabotage: a typed block that is not the record is caught", () => {
    const fake = "**Traction, 50 %** at block 1,234 (17:10 UTC): still **0**";
    const para = fake.split("**Traction, 50 %")[1] ?? "";
    expect(para).not.toContain(Number(after.block).toLocaleString("en-US"));
  });
});
