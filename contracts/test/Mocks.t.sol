// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Fixture} from "./Fixture.sol";
import {MockB20} from "../src/mocks/MockB20.sol";
import {MockFeed} from "../src/mocks/MockFeed.sol";
import {IERC8056} from "../src/interfaces/IERC8056.sol";

contract MocksTest is Fixture {
    function test_MockB20_Views() public view {
        assertEq(token.symbol(), "SNDKc");
        assertEq(token.decimals(), 8);
        assertEq(token.mirror(), mirror);
        assertEq(token.multiplier(), WAD);
        assertEq(token.newUIMultiplier(), WAD);
        assertEq(token.effectiveAt(), 0);
    }

    function test_MockB20_Constructor_Reverts() public {
        vm.expectRevert(MockB20.ZeroMultiplier.selector);
        new MockB20(mirror, "X", 0);
        vm.expectRevert(MockB20.ZeroAddress.selector);
        new MockB20(address(0), "X", WAD);
    }

    function test_MockB20_OnlyMirror() public {
        vm.expectRevert(MockB20.NotMirror.selector);
        token.setScheduled(8 * WAD, T0 + 1);
        vm.expectRevert(MockB20.NotMirror.selector);
        token.setMultiplier(2 * WAD);
    }

    /// Scheduled change: event at scheduling time, value switches by time alone (SNDKc on mainnet).
    function test_MockB20_Scheduled() public {
        vm.expectEmit(false, false, false, true, address(token));
        emit IERC8056.UIMultiplierUpdated(WAD, 8 * WAD, T0 + 10);
        _schedule(8 * WAD, T0 + 10);
        vm.warp(T0 + 9);
        assertEq(token.uiMultiplier(), WAD);
        vm.warp(T0 + 10);
        assertEq(token.uiMultiplier(), 8 * WAD);
        assertEq(token.newUIMultiplier(), 8 * WAD);
        assertEq(token.effectiveAt(), T0 + 10);
        // rescheduling after it applied keeps 8 as the base
        _schedule(16 * WAD, T0 + 20);
        assertEq(token.uiMultiplier(), 8 * WAD);
    }

    function test_MockB20_Scheduled_Reverts() public {
        vm.startPrank(mirror);
        vm.expectRevert(MockB20.ZeroMultiplier.selector);
        token.setScheduled(0, T0 + 1);
        vm.expectRevert(abi.encodeWithSelector(MockB20.NotInFuture.selector, T0));
        token.setScheduled(8 * WAD, T0);
        vm.expectRevert(MockB20.ZeroMultiplier.selector);
        token.setMultiplier(0);
        vm.stopPrank();
    }

    /// Immediate change (NVDAc dividend): new value now, effectiveAt reset to 0.
    function test_MockB20_Immediate() public {
        _schedule(8 * WAD, T0 + 10);
        vm.expectEmit(false, false, false, true, address(token));
        emit IERC8056.UIMultiplierUpdated(WAD, 1_000_537_939_576_369_481, 0);
        vm.prank(mirror);
        token.setMultiplier(1_000_537_939_576_369_481);
        assertEq(token.uiMultiplier(), 1_000_537_939_576_369_481);
        assertEq(token.newUIMultiplier(), 1_000_537_939_576_369_481);
        assertEq(token.effectiveAt(), 0);
    }

    function test_MockFeed() public {
        assertEq(src.decimals(), 8);
        assertEq(src.description(), "Coinbase SNDK");
        assertEq(src.version(), 1);
        vm.expectRevert(abi.encodeWithSelector(MockFeed.NoRound.selector, uint80(0)));
        src.latestRoundData();
        vm.expectRevert(MockFeed.NotMirror.selector);
        src.set(1, T0);
        vm.startPrank(mirror);
        vm.expectRevert(abi.encodeWithSelector(MockFeed.FutureTimestamp.selector, T0 + 1));
        src.set(1, T0 + 1);
        vm.expectRevert(MockFeed.ZeroTimestamp.selector);
        src.set(1, 0);
        src.set(75_984_100_000, T0 - 100);
        src.set(70_921_999_992, T0);
        vm.stopPrank();
        (uint80 id, int256 a, uint256 s, uint256 u, uint80 r) = src.latestRoundData();
        assertEq(id, 2);
        assertEq(a, 70_921_999_992);
        assertEq(s, T0);
        assertEq(u, T0);
        assertEq(r, 2);
        (, a,, u,) = src.getRoundData(1);
        assertEq(a, 75_984_100_000);
        assertEq(u, T0 - 100);
    }

    function test_MockFeed_ZeroMirror_Reverts() public {
        vm.expectRevert(MockFeed.ZeroAddress.selector);
        new MockFeed(address(0), 8, "X");
    }
}
