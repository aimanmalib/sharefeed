// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {MultiplierMath} from "../src/MultiplierMath.sol";

contract MultiplierMathHarness {
    function isChangePending(uint256 ui, uint256 next, uint256 at, uint256 nowTs) external pure returns (bool) {
        return MultiplierMath.isChangePending(ui, next, at, nowTs);
    }
}

contract MultiplierMathTest is Test {
    MultiplierMathHarness internal h = new MultiplierMathHarness();
    uint256 internal constant WAD = 1e18;

    /// SNDKc after its 1→8 change (Base mainnet, 9 Dec 2026): both multipliers 8e18, effectiveAt in the past.
    function test_SndkcAfterSplit_NotPending() public view {
        assertFalse(h.isChangePending(8 * WAD, 8 * WAD, 1_795_150_800, 1_795_150_801));
    }

    function test_FutureDifferent_Pending() public view {
        assertTrue(h.isChangePending(WAD, 8 * WAD, 2_000, 1_000));
    }

    function test_AtEffectiveSecond_NotPending() public view {
        assertFalse(h.isChangePending(WAD, 8 * WAD, 1_000, 1_000));
    }

    function testFuzz_SameMultiplier_NeverPending(uint256 m, uint256 at, uint256 nowTs) public view {
        assertFalse(h.isChangePending(m, m, at, nowTs));
    }

    function testFuzz_PastOrNow_NeverPending(uint256 ui, uint256 next, uint256 at, uint256 nowTs) public view {
        vm.assume(at <= nowTs);
        assertFalse(h.isChangePending(ui, next, at, nowTs));
    }
}
