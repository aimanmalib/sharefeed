// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {IERC8056} from "../interfaces/IERC8056.sol";

/// @title MockB20
/// @notice ERC-8056 multiplier views only (no balances, no transfers) for the Base Sepolia demo, where no B20
///         token exists. Values are copied from Base mainnet by the project's mirror wallet — project work, not usage.
/// @dev Behaves like the mainnet token: a scheduled change applies by time alone (uiMultiplier() switches at
///      effectiveAt, no log); an immediate change emits UIMultiplierUpdated with effectiveAt = 0.
contract MockB20 is IERC8056 {
    address public immutable mirror;
    string public symbol;
    uint8 public constant decimals = 8;

    uint256 private _ui;
    uint256 private _next;
    uint256 private _at;

    error NotMirror();
    error ZeroAddress();
    error ZeroMultiplier();
    error NotInFuture(uint256 effectiveAt);

    constructor(address mirror_, string memory symbol_, uint256 multiplier_) {
        if (mirror_ == address(0)) revert ZeroAddress();
        if (multiplier_ == 0) revert ZeroMultiplier();
        mirror = mirror_;
        symbol = symbol_;
        _ui = multiplier_;
        _next = multiplier_;
    }

    modifier onlyMirror() {
        if (msg.sender != mirror) revert NotMirror();
        _;
    }

    function uiMultiplier() public view returns (uint256) {
        return (_at != 0 && block.timestamp >= _at) ? _next : _ui;
    }

    function multiplier() external view returns (uint256) {
        return uiMultiplier();
    }

    function newUIMultiplier() external view returns (uint256) {
        return _next;
    }

    function effectiveAt() external view returns (uint256) {
        return _at;
    }

    /// @notice Schedule a change at a future time (like SNDKc 1 -> 8).
    function setScheduled(uint256 next, uint256 at) external onlyMirror {
        if (next == 0) revert ZeroMultiplier();
        if (at <= block.timestamp) revert NotInFuture(at);
        uint256 cur = uiMultiplier();
        _ui = cur;
        _next = next;
        _at = at;
        emit UIMultiplierUpdated(cur, next, at);
    }

    /// @notice Apply a change now (like the NVDAc dividend adjustment).
    function setMultiplier(uint256 m) external onlyMirror {
        if (m == 0) revert ZeroMultiplier();
        uint256 cur = uiMultiplier();
        _ui = m;
        _next = m;
        _at = 0;
        emit UIMultiplierUpdated(cur, m, 0);
    }
}
