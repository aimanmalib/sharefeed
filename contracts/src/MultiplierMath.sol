// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @title MultiplierMath
/// @notice ERC-8056 multiplier helpers shared by Sharefeed contracts.
/// @dev Multipliers are WAD fixed point (1e18 = one share per token).
library MultiplierMath {
    uint256 internal constant WAD = 1e18;

    /// @notice A scheduled change is pending only when it is in the future AND differs from the current multiplier.
    /// @dev `newUIMultiplier != 0` alone is a false positive: after a change the token keeps reporting
    ///      newUIMultiplier == uiMultiplier with a past effectiveAt (measured on SNDKc, Base mainnet).
    function isChangePending(uint256 uiMultiplier, uint256 newUIMultiplier, uint256 effectiveAt, uint256 nowTs)
        internal
        pure
        returns (bool)
    {
        return effectiveAt > nowTs && newUIMultiplier != uiMultiplier;
    }
}
