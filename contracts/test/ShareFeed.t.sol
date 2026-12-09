// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Fixture, RawToken} from "./Fixture.sol";
import {ShareFeed} from "../src/ShareFeed.sol";
import {IAggregatorV3} from "../src/interfaces/IAggregatorV3.sol";
import {IERC8056} from "../src/interfaces/IERC8056.sol";

contract ShareFeedTest is Fixture {
    function test_Metadata() public view {
        assertEq(feed.decimals(), 8);
        assertEq(feed.description(), "SNDKc share-equivalent (Sharefeed)");
        assertEq(feed.version(), 1);
        assertEq(address(feed.source()), address(src));
        assertEq(address(feed.token()), address(token));
        assertEq(feed.maxStaleness(), STALE);
        assertEq(feed.guardWindow(), GUARD);
    }

    function test_Constructor_Reverts() public {
        vm.expectRevert(ShareFeed.ZeroAddress.selector);
        new ShareFeed(IAggregatorV3(address(0)), token, STALE, GUARD, "X");
        vm.expectRevert(ShareFeed.ZeroAddress.selector);
        new ShareFeed(src, IERC8056(address(0)), STALE, GUARD, "X");
        vm.expectRevert(ShareFeed.ZeroStaleness.selector);
        new ShareFeed(src, token, 0, GUARD, "X");
    }

    /// SNDKc: token price 759.841 with multiplier 8 -> 94.980125 per share.
    function test_LatestRoundData_DividesByMultiplier() public {
        _price(75_984_100_000);
        _schedule(8 * WAD, T0 + 100);
        (, int256 before,,,) = feed.latestRoundData();
        assertEq(before, 75_984_100_000);
        vm.warp(T0 + 100); // applies by time alone, no tx
        (uint80 id, int256 answer, uint256 startedAt, uint256 updatedAt, uint80 inRound) = feed.latestRoundData();
        assertEq(answer, 9_498_012_500);
        assertEq(id, 1);
        assertEq(inRound, 1);
        assertEq(startedAt, T0);
        assertEq(updatedAt, T0);
        assertEq(feed.currentMultiplier(), 8 * WAD);
    }

    function test_TokenPrice_Raw() public {
        _price(70_921_999_992);
        (int256 a, uint256 at) = feed.tokenPrice();
        assertEq(a, 70_921_999_992);
        assertEq(at, T0);
    }

    function test_Stale_Reverts() public {
        _price(1e8);
        vm.warp(T0 + STALE); // exactly at the limit is fine
        feed.latestRoundData();
        vm.warp(T0 + STALE + 1);
        vm.expectRevert(abi.encodeWithSelector(ShareFeed.StalePrice.selector, T0, T0 + STALE + 1, STALE));
        feed.latestRoundData();
    }

    function test_FutureUpdatedAt_Reverts() public {
        RawFeed f = new RawFeed();
        f.set(1e8, T0 + 5);
        ShareFeed sf = new ShareFeed(f, token, STALE, GUARD, "X");
        vm.expectRevert(abi.encodeWithSelector(ShareFeed.StalePrice.selector, T0 + 5, T0, STALE));
        sf.latestRoundData();
    }

    function test_NonPositive_Reverts() public {
        _price(0);
        vm.expectRevert(abi.encodeWithSelector(ShareFeed.NonPositivePrice.selector, int256(0)));
        feed.latestRoundData();
        _price(-1);
        vm.expectRevert(abi.encodeWithSelector(ShareFeed.NonPositivePrice.selector, int256(-1)));
        feed.tokenPrice();
        vm.expectRevert(abi.encodeWithSelector(ShareFeed.NonPositivePrice.selector, int256(-5)));
        feed.toSharePrice(-5, WAD);
    }

    function test_ZeroMultiplier_Reverts() public {
        RawToken raw = new RawToken();
        ShareFeed sf = new ShareFeed(src, raw, STALE, GUARD, "X");
        _price(1e8);
        vm.expectRevert(ShareFeed.ZeroMultiplier.selector);
        sf.latestRoundData();
        vm.expectRevert(ShareFeed.ZeroMultiplier.selector);
        sf.currentMultiplier();
        vm.expectRevert(ShareFeed.ZeroMultiplier.selector);
        feed.toSharePrice(1, 0);
    }

    function test_Overflow_Reverts() public {
        vm.expectRevert(ShareFeed.PriceOverflow.selector);
        feed.toSharePrice(type(int256).max, WAD);
        // fits uint256 after * 1e18 but not int256 after / 1
        vm.expectRevert(ShareFeed.PriceOverflow.selector);
        feed.toSharePrice(int256(uint256(type(uint256).max / WAD)), 1);
    }

    function test_GetRoundData_Unsupported() public {
        vm.expectRevert(ShareFeed.HistoricalRoundsUnsupported.selector);
        feed.getRoundData(1);
    }

    /// Rounding is floor: share * m <= answer * 1e18 < (share + 1) * m.
    function testFuzz_RoundingFloor(uint128 answer, uint256 m) public view {
        vm.assume(answer > 0);
        m = bound(m, 1, 1e30);
        int256 share = feed.toSharePrice(int256(uint256(answer)), m);
        uint256 s = uint256(share);
        uint256 lhs = uint256(answer) * WAD;
        assertLe(s * m, lhs);
        assertGt((s + 1) * m, lhs);
    }

    /// Multiplier 1e18 leaves the price unchanged; a larger multiplier never raises it.
    function testFuzz_IdentityAndMonotonic(uint128 answer, uint256 m) public view {
        vm.assume(answer > 0);
        m = bound(m, WAD, 1e30);
        int256 a = int256(uint256(answer));
        assertEq(feed.toSharePrice(a, WAD), a);
        assertLe(feed.toSharePrice(a, m), a);
    }

    function test_PendingAction_None() public view {
        (bool pending, uint256 cur, uint256 next, uint256 at, uint256 left) = feed.pendingAction();
        assertFalse(pending);
        assertEq(cur, WAD);
        assertEq(next, WAD);
        assertEq(at, 0);
        assertEq(left, 0);
    }

    function test_PendingAction_Scheduled_ThenApplied() public {
        _schedule(8 * WAD, T0 + 3600);
        (bool pending, uint256 cur, uint256 next, uint256 at, uint256 left) = feed.pendingAction();
        assertTrue(pending);
        assertEq(cur, WAD);
        assertEq(next, 8 * WAD);
        assertEq(at, T0 + 3600);
        assertEq(left, 3600);
        vm.warp(T0 + 3600);
        (pending, cur, next, at, left) = feed.pendingAction();
        assertFalse(pending); // SNDKc state after the change: 8e18 / 8e18 with effectiveAt reached
        assertEq(cur, 8 * WAD);
        assertEq(next, 8 * WAD);
        assertEq(at, T0 + 3600);
        assertEq(left, 0);
    }

    /// SNDKc on 9 Dec 2026: newUIMultiplier != 0 but nothing pending (effectiveAt in the past, same value).
    function test_PendingAction_SndkcFalsePositive() public {
        RawToken raw = new RawToken();
        raw.set(8 * WAD, 8 * WAD, 1_795_150_800);
        ShareFeed sf = new ShareFeed(src, raw, STALE, GUARD, "SNDKc");
        vm.warp(1_796_818_700);
        (bool pending,,,,) = sf.pendingAction();
        assertFalse(pending);
        sf.assertNoActionWithin(type(uint256).max);
    }

    function test_AssertNoActionWithin() public {
        _schedule(8 * WAD, T0 + GUARD + 10);
        feed.assertNoActionWithin(GUARD + 9);
        feed.assertNoActionWithinGuard();
        vm.expectRevert(abi.encodeWithSelector(ShareFeed.ActionWithin.selector, T0 + GUARD + 10, GUARD + 10, GUARD + 10));
        feed.assertNoActionWithin(GUARD + 10);
        vm.warp(T0 + 10);
        vm.expectRevert(abi.encodeWithSelector(ShareFeed.ActionWithin.selector, T0 + GUARD + 10, GUARD, GUARD));
        feed.assertNoActionWithinGuard();
        vm.warp(T0 + GUARD + 10); // applied: no longer pending
        feed.assertNoActionWithinGuard();
    }

    function testFuzz_AssertNoActionWithin_MatchesPending(uint32 lead, uint32 window) public {
        lead = uint32(bound(lead, 1, type(uint32).max));
        _schedule(8 * WAD, T0 + lead);
        if (lead <= window) {
            vm.expectRevert(abi.encodeWithSelector(ShareFeed.ActionWithin.selector, T0 + lead, lead, window));
        }
        feed.assertNoActionWithin(window);
    }
}

/// Feed stub with an arbitrary updatedAt (MockFeed refuses future timestamps).
contract RawFeed is IAggregatorV3 {
    int256 internal _a;
    uint256 internal _at;

    function set(int256 a, uint256 at) external {
        _a = a;
        _at = at;
    }

    function decimals() external pure returns (uint8) {
        return 8;
    }

    function description() external pure returns (string memory) {
        return "raw";
    }

    function version() external pure returns (uint256) {
        return 1;
    }

    function getRoundData(uint80) external view returns (uint80, int256, uint256, uint256, uint80) {
        return (1, _a, _at, _at, 1);
    }

    function latestRoundData() external view returns (uint80, int256, uint256, uint256, uint80) {
        return (1, _a, _at, _at, 1);
    }
}
