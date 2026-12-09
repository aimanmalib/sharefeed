// ERC-8056 scheduled multiplier change rule.
// A change is pending only when it takes effect in the future AND differs from the current multiplier.
// `newUIMultiplier != 0` alone is a false positive: after a change takes effect the token keeps reporting
// newUIMultiplier == uiMultiplier with an effectiveAt in the past (measured on SNDKc, see PELAN facts).

export interface MultiplierState {
  uiMultiplier: bigint;
  newUIMultiplier: bigint;
  effectiveAt: bigint; // unix seconds
}

export function isChangePending(state: MultiplierState, now: bigint): boolean {
  return state.effectiveAt > now && state.newUIMultiplier !== state.uiMultiplier;
}
