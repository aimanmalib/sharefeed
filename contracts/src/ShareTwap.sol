// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {ShareFeed} from "./ShareFeed.sol";

/// @title ShareTwap
/// @notice Time-weighted average share-equivalent price for one ShareFeed that stays continuous across
///         multiplier changes (splits, dividend adjustments).
/// @dev The accumulator integrates the TOKEN price (continuous across a change, ADR 0002) over time; consult()
///      converts the average with the multiplier in force NOW. The result is the TWAP expressed in today's
///      shares (split-adjusted), so a window that crosses a 1 -> 8 change does not blend old and new share
///      units (ADR 0003). checkpoint() is public and permissionless; there is no owner and no value transfer.
contract ShareTwap {
    struct Observation {
        uint64 timestamp;
        /// sum of tokenPrice * seconds up to `timestamp`
        uint256 cumulative;
        /// token price held from `timestamp` until the next observation
        uint256 price;
    }

    ShareFeed public immutable feed;
    /// @notice Ring buffer size: the oldest consultable point is `capacity` checkpoints back.
    uint256 public immutable capacity;

    Observation[] private _obs;
    /// @notice Index of the newest observation in the ring buffer.
    uint256 public newest;

    event Checkpoint(address indexed token, int256 sharePrice, uint256 uiMultiplier, uint256 timestamp);

    error ZeroAddress();
    error CapacityTooSmall();
    error AlreadyCheckpointed(uint256 timestamp);
    error NoCheckpoint();
    error ZeroWindow();
    error WindowTooLong(uint256 window, uint256 oldestTimestamp);
    error CheckpointStale(uint256 lastTimestamp, uint256 nowTs, uint256 maxAge);

    constructor(ShareFeed feed_, uint256 capacity_) {
        if (address(feed_) == address(0)) revert ZeroAddress();
        if (capacity_ < 2) revert CapacityTooSmall();
        feed = feed_;
        capacity = capacity_;
    }

    /// @notice Number of stored observations (≤ capacity).
    function observationCount() external view returns (uint256) {
        return _obs.length;
    }

    /// @notice Observation at ring index `i` (raw storage order).
    function observation(uint256 i) external view returns (Observation memory) {
        return _obs[i];
    }

    /// @notice Records the current token price. Anyone may call; one checkpoint per second at most.
    function checkpoint() external {
        (int256 answer,) = feed.tokenPrice(); // reverts on stale or non-positive price
        uint256 m = feed.currentMultiplier();
        uint256 nowTs = block.timestamp;
        uint256 cumulative;
        uint256 n = _obs.length;
        if (n != 0) {
            Observation memory last = _obs[newest];
            if (last.timestamp == nowTs) revert AlreadyCheckpointed(nowTs);
            cumulative = last.cumulative + last.price * (nowTs - last.timestamp);
        }
        // forge-lint: disable-next-line(unsafe-typecast)
        Observation memory o = Observation(uint64(nowTs), cumulative, uint256(answer));
        if (n < capacity) {
            _obs.push(o);
            newest = n;
        } else {
            newest = (newest + 1) % capacity;
            _obs[newest] = o;
        }
        emit Checkpoint(address(feed.token()), feed.toSharePrice(answer, m), m, nowTs);
    }

    /// @notice Share-equivalent TWAP over the last `window` seconds, in the source feed's decimals.
    /// @dev Reverts when the newest checkpoint is older than the feed's maxStaleness (the held price would be stale)
    ///      or when the window reaches before the oldest stored checkpoint.
    function consult(uint32 window) external view returns (int256) {
        return feed.toSharePrice(_tokenTwap(window), feed.currentMultiplier());
    }

    /// @notice Token-price TWAP over the last `window` seconds (no multiplier applied).
    function consultTokenPrice(uint32 window) external view returns (int256) {
        return _tokenTwap(window);
    }

    function _tokenTwap(uint32 window) private view returns (int256) {
        if (window == 0) revert ZeroWindow();
        uint256 n = _obs.length;
        if (n == 0) revert NoCheckpoint();
        uint256 nowTs = block.timestamp;
        Observation memory last = _obs[newest];
        uint256 maxAge = feed.maxStaleness();
        if (nowTs - last.timestamp > maxAge) revert CheckpointStale(last.timestamp, nowTs, maxAge);
        if (window > nowTs) revert WindowTooLong(window, _obs[n < capacity ? 0 : (newest + 1) % capacity].timestamp);

        uint256 target = nowTs - window;
        uint256 cumNow = last.cumulative + last.price * (nowTs - last.timestamp);
        // newest observation at or before target (walk back at most `n` entries)
        uint256 idx = newest;
        for (uint256 k = 0; k < n; ++k) {
            Observation memory o = _obs[idx];
            if (o.timestamp <= target) {
                uint256 cumTarget = o.cumulative + o.price * (target - o.timestamp);
                // forge-lint: disable-next-line(unsafe-typecast)
                return int256((cumNow - cumTarget) / window);
            }
            idx = idx == 0 ? n - 1 : idx - 1;
        }
        revert WindowTooLong(window, _obs[n < capacity ? 0 : (newest + 1) % capacity].timestamp);
    }
}
