// Minimal ABIs, hand-written from contracts/src (test/abi.test.ts checks every name and signature against the Solidity source).

export const erc8056Abi = [
  { type: "function", name: "uiMultiplier", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", name: "newUIMultiplier", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", name: "effectiveAt", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
] as const;

export const shareFeedAbi = [
  { type: "function", name: "decimals", stateMutability: "view", inputs: [], outputs: [{ type: "uint8" }] },
  { type: "function", name: "description", stateMutability: "view", inputs: [], outputs: [{ type: "string" }] },
  { type: "function", name: "token", stateMutability: "view", inputs: [], outputs: [{ type: "address" }] },
  { type: "function", name: "source", stateMutability: "view", inputs: [], outputs: [{ type: "address" }] },
  { type: "function", name: "maxStaleness", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
  { type: "function", name: "guardWindow", stateMutability: "view", inputs: [], outputs: [{ type: "uint256" }] },
  {
    type: "function",
    name: "latestRoundData",
    stateMutability: "view",
    inputs: [],
    outputs: [
      { name: "roundId", type: "uint80" },
      { name: "answer", type: "int256" },
      { name: "startedAt", type: "uint256" },
      { name: "updatedAt", type: "uint256" },
      { name: "answeredInRound", type: "uint80" },
    ],
  },
  {
    type: "function",
    name: "tokenPrice",
    stateMutability: "view",
    inputs: [],
    outputs: [
      { name: "answer", type: "int256" },
      { name: "updatedAt", type: "uint256" },
    ],
  },
  {
    type: "function",
    name: "pendingAction",
    stateMutability: "view",
    inputs: [],
    outputs: [
      { name: "pending", type: "bool" },
      { name: "current", type: "uint256" },
      { name: "next", type: "uint256" },
      { name: "effectiveAt", type: "uint256" },
      { name: "secondsUntil", type: "uint256" },
    ],
  },
  {
    type: "error",
    name: "StalePrice",
    inputs: [
      { name: "updatedAt", type: "uint256" },
      { name: "nowTs", type: "uint256" },
      { name: "maxStaleness", type: "uint256" },
    ],
  },
  { type: "error", name: "NonPositivePrice", inputs: [{ name: "answer", type: "int256" }] },
  { type: "error", name: "ZeroMultiplier", inputs: [] },
  { type: "error", name: "PriceOverflow", inputs: [] },
] as const;

/** Canonical Multicall3 deployment (same address on Base and Base Sepolia). */
export const MULTICALL3 = "0xcA11bde05977b3631167028862bE2a173976CA11" as const;
