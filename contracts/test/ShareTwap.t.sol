// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Fixture} from "./Fixture.sol";
import {ShareFeed} from "../src/ShareFeed.sol";
import {ShareTwap} from "../src/ShareTwap.sol";

contract ShareTwapTest is Fixture {
    event Checkpoint(address indexed token, int256 sharePrice, uint256 uiMultiplier, uint256 timestamp);

    function _cp(int256 answer) internal {
        _price(answer);
        twap.checkpoint();
    }

    function test_Constructor_Reverts() public {
        vm.expectRevert(ShareTwap.ZeroAddress.selector);
        new ShareTwap(ShareFeed(address(0)), 8);
        vm.expectRevert(ShareTwap.CapacityTooSmall.selector);
        new ShareTwap(feed, 1);
    }

    function test_Checkpoint_EmitsAndStores() public {
        _schedule(8 * WAD, T0 + 1);
        _price(800e8);
        vm.warp(T0 + 1);
        _price(800e8);
        vm.expectEmit(true, false, false, true, address(twap));
        emit Checkpoint(address(token), 100e8, 8 * WAD, T0 + 1);
        twap.checkpoint();
        assertEq(twap.observationCount(), 1);
        ShareTwap.Observation memory o = twap.observation(0);
        assertEq(o.timestamp, T0 + 1);
        assertEq(o.cumulative, 0);
        assertEq(o.price, 800e8);
    }

    function test_Checkpoint_SameSecond_Reverts() public {
        _cp(1e8);
        vm.expectRevert(abi.encodeWithSelector(ShareTwap.AlreadyCheckpointed.selector, T0));
        twap.checkpoint();
    }

    function test_Checkpoint_StaleFeed_Reverts() public {
        _price(1e8);
        vm.warp(T0 + STALE + 1);
        vm.expectRevert(abi.encodeWithSelector(ShareFeed.StalePrice.selector, T0, T0 + STALE + 1, STALE));
        twap.checkpoint();
    }

    function test_Consult_Errors() public {
        vm.expectRevert(ShareTwap.ZeroWindow.selector);
        twap.consult(0);
        vm.expectRevert(ShareTwap.NoCheckpoint.selector);
        twap.consult(1);
        _cp(1e8);
        vm.expectRevert(abi.encodeWithSelector(ShareTwap.WindowTooLong.selector, 1, T0));
        twap.consult(1); // window starts before the first checkpoint
        vm.warp(T0 + 10);
        vm.expectRevert(abi.encodeWithSelector(ShareTwap.WindowTooLong.selector, uint32(T0 + 11), T0));
        twap.consult(uint32(T0 + 11)); // window longer than chain time
        assertEq(twap.consult(10), 1e8);
        vm.warp(T0 + STALE + 1);
        vm.expectRevert(abi.encodeWithSelector(ShareTwap.CheckpointStale.selector, T0, T0 + STALE + 1, STALE));
        twap.consult(10);
    }

    /// 100 for 30 s then 200 for 10 s -> 125 over 40 s; 200 over the last 10 s; interpolates inside a segment.
    function test_Consult_TimeWeighted() public {
        _cp(100e8);
        vm.warp(T0 + 30);
        _cp(200e8);
        vm.warp(T0 + 40);
        assertEq(twap.consultTokenPrice(40), 125e8);
        assertEq(twap.consult(40), 125e8);
        assertEq(twap.consult(10), 200e8);
        assertEq(twap.consult(20), 150e8);
    }

    function test_RingBuffer_Wraps() public {
        for (uint256 i = 0; i < 10; ++i) {
            vm.warp(T0 + i * 100);
            _cp(int256((i + 1) * 1e8));
        }
        assertEq(twap.observationCount(), 8);
        assertEq(twap.newest(), 1);
        vm.warp(T0 + 950);
        // oldest kept checkpoint is i = 2 at T0 + 200
        vm.expectRevert(abi.encodeWithSelector(ShareTwap.WindowTooLong.selector, 751, T0 + 200));
        twap.consult(751);
        assertEq(twap.consult(750), int256((3 + 4 + 5 + 6 + 7 + 8 + 9) * 100e8 + 10e8 * 50) / 750);
    }

    /// Constant token price across a 1 -> m change: the Sharefeed TWAP equals the spot share price for any window,
    /// while a naive average of share prices read before and after blends two share units.
    function testFuzz_ContinuousAcrossChange(uint64 price, uint256 m, uint32 before, uint32 after_) public {
        price = uint64(bound(price, 1e6, 1e14));
        m = bound(m, WAD + 1, 1000 * WAD);
        before = uint32(bound(before, 1, 1e7));
        after_ = uint32(bound(after_, 1, STALE)); // held price must stay fresh
        _cp(int256(uint256(price)));
        _schedule(m, T0 + before);
        vm.warp(T0 + before);
        _cp(int256(uint256(price)));
        vm.warp(T0 + uint256(before) + after_);
        int256 spot = feed.toSharePrice(int256(uint256(price)), m);
        assertEq(twap.consult(uint32(uint256(before) + after_)), spot);
    }
}
