// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {Test} from "forge-std/Test.sol";
import {ShareFeed} from "../src/ShareFeed.sol";
import {ShareTwap} from "../src/ShareTwap.sol";
import {MockB20} from "../src/mocks/MockB20.sol";
import {MockFeed} from "../src/mocks/MockFeed.sol";

/// The Sepolia runner appends the ERC-8021 builder-code suffix to every creation (ADR 0005). These tests deploy from
/// initcode + suffix and check that each constructor still decodes exactly the arguments it was given.
contract BuilderSuffixTest is Test {
    // ERC-8021 schema 0 for "bc_bhch2dwq": code, length byte 0x0b, schema 0x00, 16-byte marker.
    bytes internal constant SUFFIX = hex"62635f62686368326477710b0080218021802180218021802180218021";
    address internal mirror = makeAddr("mirror");

    function _create(bytes memory initcode) internal returns (address a) {
        bytes memory code = bytes.concat(initcode, SUFFIX);
        assembly {
            a := create(0, add(code, 0x20), mload(code))
        }
        assertTrue(a != address(0), "creation with suffix failed");
    }

    function test_CreationsDecodeArgsWithSuffix() public {
        vm.warp(1_795_000_000);
        MockFeed src = MockFeed(_create(abi.encodePacked(type(MockFeed).creationCode, abi.encode(mirror, uint8(8), "Coinbase SNDK"))));
        assertEq(src.decimals(), 8);
        assertEq(src.description(), "Coinbase SNDK");
        assertEq(src.mirror(), mirror);

        MockB20 tok = MockB20(_create(abi.encodePacked(type(MockB20).creationCode, abi.encode(mirror, "SNDKc-replay", 1e18))));
        assertEq(tok.symbol(), "SNDKc-replay");
        assertEq(tok.uiMultiplier(), 1e18);

        ShareFeed sf = ShareFeed(
            _create(abi.encodePacked(type(ShareFeed).creationCode, abi.encode(src, tok, uint256(259_200), uint256(86_400), "SNDKc-replay")))
        );
        assertEq(sf.description(), "SNDKc-replay share-equivalent (Sharefeed)");
        assertEq(sf.maxStaleness(), 259_200);
        assertEq(sf.guardWindow(), 86_400);

        ShareTwap tw = ShareTwap(_create(abi.encodePacked(type(ShareTwap).creationCode, abi.encode(sf, uint256(64)))));
        assertEq(address(tw.feed()), address(sf));
        assertEq(tw.capacity(), 64);
    }

    function test_CallsIgnoreSuffix() public {
        vm.warp(1_795_000_000);
        MockFeed src = new MockFeed(mirror, 8, "Coinbase SNDK");
        vm.prank(mirror);
        (bool ok,) = address(src).call(bytes.concat(abi.encodeCall(MockFeed.set, (70_128_000_000, 1_794_999_000)), SUFFIX));
        assertTrue(ok);
        (, int256 answer,, uint256 updatedAt,) = src.latestRoundData();
        assertEq(answer, 70_128_000_000);
        assertEq(updatedAt, 1_794_999_000);
    }
}
