// «For builders» block (P11d, ADR 0022). The SDK install line comes from config/sharefeed.json web.sdk.installUrl:
// empty = the block keeps the earlier text (no install line); set = the lede names the release tarball and the
// TypeScript sample starts with the npm command. Kept free of DOM so tests can call it.

export function installCommand(installUrl: string): string {
  return installUrl ? `npm i ${installUrl}` : "";
}

export function builderLedeKey(installUrl: string): "build.p" | "build.pInstall" {
  return installUrl ? "build.pInstall" : "build.p";
}

export function tsSample(installUrl: string, tokenAddress: string): string {
  const install = installCommand(installUrl);
  return `${install ? `// ${install}\n\n` : ""}import { readToken, pendingAction, toSharePrice }
  from "@sharefeed/sdk";

const t = await readToken(client, "${tokenAddress}");
const share = toSharePrice(tokenAnswer, t.uiMultiplier);
const next = pendingAction(t, now);`;
}
