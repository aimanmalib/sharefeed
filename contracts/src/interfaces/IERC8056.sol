// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

/// @notice ERC-8056 multiplier views used by Sharefeed (Coinbase B20 tokens on Base). All multipliers are WAD.
/// @dev A scheduled change applies by time alone: from the first block with timestamp >= effectiveAt,
///      uiMultiplier() returns the new value and no log is emitted (ADR 0002). Read it live.
interface IERC8056 {
    event UIMultiplierUpdated(uint256 oldMultiplier, uint256 newMultiplier, uint256 effectiveAt);

    function uiMultiplier() external view returns (uint256);
    function newUIMultiplier() external view returns (uint256);
    function effectiveAt() external view returns (uint256);
}
