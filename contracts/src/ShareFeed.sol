// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {IAggregatorV3} from "./interfaces/IAggregatorV3.sol";
import {IERC8056} from "./interfaces/IERC8056.sol";
import {MultiplierMath} from "./MultiplierMath.sol";

/// @title ShareFeed
/// @notice Share-equivalent price of one ERC-8056 (B20) token, served as an AggregatorV3 feed:
///         answer = tokenFeedAnswer * 1e18 / token.uiMultiplier(), rounded down (ADR 0003).
/// @dev The source feed prices one TOKEN (ADR 0002). No owner, no setters, no value transfer: every
///      parameter is immutable and the multiplier is read live on each call.
contract ShareFeed is IAggregatorV3 {
    IAggregatorV3 public immutable source;
    IERC8056 public immutable token;
    /// @notice Oldest acceptable source update, in seconds (stock feeds pause on weekends; see config/sharefeed.json).
    uint256 public immutable maxStaleness;
    /// @notice Default window for assertNoActionWithinGuard(), in seconds.
    uint256 public immutable guardWindow;
    string private _description;

    error ZeroAddress();
    error ZeroStaleness();
    error StalePrice(uint256 updatedAt, uint256 nowTs, uint256 maxStaleness);
    error NonPositivePrice(int256 answer);
    error ZeroMultiplier();
    error PriceOverflow();
    error HistoricalRoundsUnsupported();
    error ActionWithin(uint256 effectiveAt, uint256 secondsUntil, uint256 window);

    constructor(IAggregatorV3 source_, IERC8056 token_, uint256 maxStaleness_, uint256 guardWindow_, string memory symbol_) {
        if (address(source_) == address(0) || address(token_) == address(0)) revert ZeroAddress();
        if (maxStaleness_ == 0) revert ZeroStaleness();
        source = source_;
        token = token_;
        maxStaleness = maxStaleness_;
        guardWindow = guardWindow_;
        _description = string.concat(symbol_, " share-equivalent (Sharefeed)");
    }

    function decimals() external view returns (uint8) {
        return source.decimals();
    }

    function description() external view returns (string memory) {
        return _description;
    }

    function version() external pure returns (uint256) {
        return 1;
    }

    /// @notice Past rounds were priced under a multiplier this contract cannot recover, so they are not served.
    function getRoundData(uint80) external pure returns (uint80, int256, uint256, uint256, uint80) {
        revert HistoricalRoundsUnsupported();
    }

    /// @notice Latest source round with the answer converted to one share.
    function latestRoundData()
        external
        view
        returns (uint80 roundId, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound)
    {
        int256 tokenAnswer;
        (roundId, tokenAnswer, startedAt, updatedAt, answeredInRound) = _freshTokenRound();
        answer = toSharePrice(tokenAnswer, _liveMultiplier());
    }

    /// @notice Validated source answer (price of one token) and its update time.
    function tokenPrice() external view returns (int256 answer, uint256 updatedAt) {
        (, answer,, updatedAt,) = _freshTokenRound();
    }

    /// @notice Current multiplier as the token reports it now (reverts when zero).
    function currentMultiplier() external view returns (uint256) {
        return _liveMultiplier();
    }

    /// @notice tokenAnswer * 1e18 / multiplier, rounded down. Reverts on a non-positive price, zero multiplier or int256 overflow.
    function toSharePrice(int256 tokenAnswer, uint256 multiplier) public pure returns (int256) {
        if (tokenAnswer <= 0) revert NonPositivePrice(tokenAnswer);
        if (multiplier == 0) revert ZeroMultiplier();
        uint256 a = uint256(tokenAnswer);
        if (a > type(uint256).max / MultiplierMath.WAD) revert PriceOverflow();
        uint256 share = a * MultiplierMath.WAD / multiplier;
        if (share > uint256(type(int256).max)) revert PriceOverflow();
        // casting is safe: bounded by type(int256).max on the line above.
        // forge-lint: disable-next-line(unsafe-typecast)
        return int256(share);
    }

    /// @notice Scheduled multiplier change, if one is pending (rule in MultiplierMath.isChangePending).
    /// @return pending true only when effectiveAt is in the future and the next multiplier differs.
    /// @return current multiplier now.
    /// @return next multiplier the token reports as scheduled (equals current when nothing is pending).
    /// @return effectiveAt time the change applies (raw token value).
    /// @return secondsUntil seconds left until effectiveAt; 0 when nothing is pending.
    function pendingAction()
        public
        view
        returns (bool pending, uint256 current, uint256 next, uint256 effectiveAt, uint256 secondsUntil)
    {
        current = token.uiMultiplier();
        next = token.newUIMultiplier();
        effectiveAt = token.effectiveAt();
        pending = MultiplierMath.isChangePending(current, next, effectiveAt, block.timestamp);
        if (pending) secondsUntil = effectiveAt - block.timestamp;
        else next = current;
    }

    /// @notice Reverts with ActionWithin when a scheduled change applies within `window` seconds from now.
    function assertNoActionWithin(uint256 window) public view {
        (bool pending,,, uint256 effectiveAt, uint256 secondsUntil) = pendingAction();
        if (pending && secondsUntil <= window) revert ActionWithin(effectiveAt, secondsUntil, window);
    }

    /// @notice assertNoActionWithin(guardWindow).
    function assertNoActionWithinGuard() external view {
        assertNoActionWithin(guardWindow);
    }

    function _freshTokenRound()
        private
        view
        returns (uint80 roundId, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 answeredInRound)
    {
        (roundId, answer, startedAt, updatedAt, answeredInRound) = source.latestRoundData();
        if (answer <= 0) revert NonPositivePrice(answer);
        if (updatedAt > block.timestamp || block.timestamp - updatedAt > maxStaleness) {
            revert StalePrice(updatedAt, block.timestamp, maxStaleness);
        }
    }

    function _liveMultiplier() private view returns (uint256 m) {
        m = token.uiMultiplier();
        if (m == 0) revert ZeroMultiplier();
    }
}
