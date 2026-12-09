// Shared vectors (evidence/vectors.json) — the same file forge reads in contracts/test/Vectors.t.sol.
import { readFileSync } from "node:fs";

export const vectors = JSON.parse(readFileSync(new URL("../../../evidence/vectors.json", import.meta.url), "utf8"));
export const mainnet = JSON.parse(readFileSync(new URL("../../../evidence/mainnet-p1.json", import.meta.url), "utf8"));
export const big = (xs: string[]) => xs.map((x) => BigInt(x));
