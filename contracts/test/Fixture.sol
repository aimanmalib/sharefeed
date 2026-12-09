// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {ShareFeed} from "../src/ShareFeed.sol";
import {ShareTwap} from "../src/ShareTwap.sol";
import {MockB20} from "../src/mocks/MockB20.sol";
import {MockFeed} from "../src/mocks/MockFeed.sol";
import {IERC8056} from "../src/interfaces/IERC8056.sol";

/// Token stub whose views return whatever the test stores (including zero, which MockB20 refuses).
contract RawToken is IERC8056 {
    uint256 public uiMultiplier;
    uint256 public newUIMultiplier;
    uint256 public effectiveAt;

    function set(uint256 ui, uint256 next, uint256 at) external {
        uiMultiplier = ui;
        newUIMultiplier = next;
        effectiveAt = at;
    }
}

/// Shared setup: a mirrored SNDKc-like token + feed and its ShareFeed / ShareTwap.
abstract contract Fixture is Test {
    uint256 internal constant WAD = 1e18;
    uint256 internal constant STALE = 259_200; // config/sharefeed.json feed.maxStalenessSeconds
    uint256 internal constant GUARD = 86_400; // config/sharefeed.json alerts.warningWindowSeconds
    uint256 internal constant T0 = 1_795_000_000;
    address internal mirror = makeAddr("mirror");

    MockB20 internal token;
    MockFeed internal src;
    ShareFeed internal feed;
    ShareTwap internal twap;

    function setUp() public virtual {
        vm.warp(T0);
        token = new MockB20(mirror, "SNDKc", WAD);
        src = new MockFeed(mirror, 8, "Coinbase SNDK");
        feed = new ShareFeed(src, token, STALE, GUARD, "SNDKc");
        twap = new ShareTwap(feed, 8);
    }

    function _price(int256 answer) internal {
        vm.prank(mirror);
        src.set(answer, block.timestamp);
    }

    function _schedule(uint256 next, uint256 at) internal {
        vm.prank(mirror);
        token.setScheduled(next, at);
    }
}
