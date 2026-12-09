// ERC-8056 scheduled multiplier change rule.
// A change is pending only when it takes effect in the future AND differs from the current multiplier.
// `newUIMultiplier != 0` alone is a false positive: after a change takes effect the token keeps reporting
// newUIMultiplier == uiMultiplier with an effectiveAt in the past (measured on SNDKc, see docs/RESEARCH.md).

export interface MultiplierState {
  uiMultiplier: bigint;
  newUIMultiplier: bigint;
  effectiveAt: bigint; // unix seconds
}

export function isChangePending(state: MultiplierState, now: bigint): boolean {
  return state.effectiveAt > now && state.newUIMultiplier !== state.uiMultiplier;
}

/** Same fields as ShareFeed.pendingAction(). */
export interface PendingAction {
  pending: boolean;
  /** multiplier in force now */
  current: bigint;
  /** scheduled multiplier; equals `current` when nothing is pending */
  next: bigint;
  /** raw token value */
  effectiveAt: bigint;
  /** seconds until effectiveAt; 0 when nothing is pending */
  secondsUntil: bigint;
}

export function pendingAction(state: MultiplierState, now: bigint): PendingAction {
  const pending = isChangePending(state, now);
  return {
    pending,
    current: state.uiMultiplier,
    next: pending ? state.newUIMultiplier : state.uiMultiplier,
    effectiveAt: state.effectiveAt,
    secondsUntil: pending ? state.effectiveAt - now : 0n,
  };
}

/** True when a pending change applies within `window` seconds (ShareFeed.assertNoActionWithin reverts then). */
export function actionWithin(action: PendingAction, window: bigint): boolean {
  return action.pending && action.secondsUntil <= window;
}
