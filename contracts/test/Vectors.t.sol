// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Fixture, RawToken} from "./Fixture.sol";
import {ShareFeed} from "../src/ShareFeed.sol";
import {ShareTwap} from "../src/ShareTwap.sol";

/// Shared vectors (evidence/vectors.json, built from the Base mainnet recording evidence/mainnet-p1.json).
/// The same file drives tests/vectors.test.ts, so forge and vitest agree on every value.
contract VectorsTest is Fixture {
    string internal json;

    function setUp() public override {
        super.setUp();
        json = vm.readFile(string.concat(vm.projectRoot(), "/../evidence/vectors.json"));
    }

    function _u(string memory key) internal view returns (uint256[] memory) {
        return vm.parseJsonUintArray(json, key);
    }

    function test_Config_MatchesFixtureConstants() public view {
        string memory cfg = vm.readFile(string.concat(vm.projectRoot(), "/../config/sharefeed.json"));
        assertEq(vm.parseJsonUint(cfg, ".feed.maxStalenessSeconds"), STALE);
        assertEq(vm.parseJsonUint(cfg, ".alerts.warningWindowSeconds"), GUARD);
    }

    function test_SharePriceVectors() public view {
        uint256[] memory a = _u(".sharePrice.answer");
        uint256[] memory m = _u(".sharePrice.uiMultiplier");
        uint256[] memory e = _u(".sharePrice.expected");
        assertGt(a.length, 0);
        assertEq(a.length, m.length);
        assertEq(a.length, e.length);
        for (uint256 i = 0; i < a.length; ++i) {
            assertEq(feed.toSharePrice(int256(a[i]), m[i]), int256(e[i]));
        }
    }

    function test_PendingVectors() public {
        uint256[] memory ui = _u(".pending.uiMultiplier");
        uint256[] memory nx = _u(".pending.newUIMultiplier");
        uint256[] memory at = _u(".pending.effectiveAt");
        uint256[] memory nowTs = _u(".pending.now");
        bool[] memory want = vm.parseJsonBoolArray(json, ".pending.pending");
        assertGt(ui.length, 0);
        RawToken raw = new RawToken();
        ShareFeed sf = new ShareFeed(src, raw, STALE, GUARD, "V");
        for (uint256 i = 0; i < ui.length; ++i) {
            raw.set(ui[i], nx[i], at[i]);
            vm.warp(nowTs[i]);
            (bool pending,,,,) = sf.pendingAction();
            assertEq(pending, want[i]);
        }
    }

    /// SNDKc 1 -> 8 replayed from the mainnet samples: the mock token switches at the recorded time like the real one,
    /// and the Sharefeed TWAP over a window that crosses the change stays within 1 % of the spot share price, while a
    /// naive average of share prices read on either side is off by more than 300 %.
    function test_SndkcReplay_ContinuousAcrossSplit() public {
        uint256[] memory ts = _u(".twapSndkc.timestamp");
        uint256[] memory ans = _u(".twapSndkc.answer");
        uint256[] memory mul = _u(".twapSndkc.uiMultiplier");
        uint256 change = vm.parseJsonUint(json, ".twapSndkc.changeTimestamp");
        assertEq(mul[0], WAD);
        vm.warp(ts[0]);
        _schedule(8 * WAD, change);
        uint256 iAfter; // first sample at +3600 s
        for (uint256 i = 0; i < ts.length; ++i) {
            vm.warp(ts[i]);
            assertEq(token.uiMultiplier(), mul[i], "mock multiplier differs from mainnet at sample");
            _price(int256(ans[i]));
            twap.checkpoint();
            if (ts[i] == change + 3600) {
                iAfter = i;
                break;
            }
        }
        assertGt(iAfter, 0);
        // window [change - 3600, change + 3600]: half old shares, half new
        int256 sharefeedTwap = twap.consult(7200);
        int256 spot = feed.toSharePrice(int256(ans[iAfter]), 8 * WAD);
        uint256 diffBps = _absDiff(sharefeedTwap, spot) * 10_000 / uint256(spot);
        assertLt(diffBps, 100, "Sharefeed TWAP moved >= 1 % across the split");
        // naive: average of the share price as read at each moment (old units before, new units after)
        int256 naive = (feed.toSharePrice(int256(ans[iAfter]), WAD) + spot) / 2;
        assertGt(_absDiff(naive, spot) * 100 / uint256(spot), 300, "naive blend should be far off");
        // and the token-price TWAP is flat across the change (feed is per token, ADR 0002)
        assertEq(twap.consultTokenPrice(7200), int256(ans[iAfter]));
    }

    /// Full SNDKc replay, then consult at the last sample over several windows. Expected values live in
    /// evidence/vectors.json (.twapSndkc.consult) and the SDK replay (packages/sdk/src/twap.ts) must give the same.
    function test_SndkcReplay_ConsultVectors() public {
        uint256[] memory ts = _u(".twapSndkc.timestamp");
        uint256[] memory ans = _u(".twapSndkc.answer");
        uint256[] memory w = _u(".twapSndkc.consult.window");
        uint256[] memory wantToken = _u(".twapSndkc.consult.expectedToken");
        uint256[] memory wantShare = _u(".twapSndkc.consult.expectedShare");
        uint256 cap = vm.parseJsonUint(json, ".twapSndkc.consult.capacity");
        uint256 tooLong = vm.parseJsonUint(json, ".twapSndkc.consult.windowTooLong");
        assertGt(w.length, 0);
        assertEq(w.length, wantToken.length);
        assertEq(w.length, wantShare.length);
        ShareTwap t = new ShareTwap(feed, cap);
        vm.warp(ts[0]);
        _schedule(8 * WAD, vm.parseJsonUint(json, ".twapSndkc.changeTimestamp"));
        for (uint256 i = 0; i < ts.length; ++i) {
            vm.warp(ts[i]);
            _price(int256(ans[i]));
            t.checkpoint();
        }
        for (uint256 i = 0; i < w.length; ++i) {
            assertEq(t.consultTokenPrice(uint32(w[i])), int256(wantToken[i]), "token TWAP differs from vector");
            assertEq(t.consult(uint32(w[i])), int256(wantShare[i]), "share TWAP differs from vector");
        }
        vm.expectRevert(abi.encodeWithSelector(ShareTwap.WindowTooLong.selector, tooLong, ts[0]));
        t.consult(uint32(tooLong));
    }

    function _absDiff(int256 a, int256 b) internal pure returns (uint256) {
        return a > b ? uint256(a - b) : uint256(b - a);
    }
}
