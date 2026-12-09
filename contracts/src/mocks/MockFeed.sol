// SPDX-License-Identifier: MIT
pragma solidity 0.8.28;

import {IAggregatorV3} from "../interfaces/IAggregatorV3.sol";

/// @title MockFeed
/// @notice AggregatorV3 price feed for the Base Sepolia demo. Answers are copied from the Base mainnet
///         "Coinbase <TICKER>" feed by the project's mirror wallet (project work, not usage).
contract MockFeed is IAggregatorV3 {
    struct Round {
        int256 answer;
        uint256 updatedAt;
    }

    address public immutable mirror;
    uint8 public immutable decimals;
    string public description;
    uint80 public latestRound;
    mapping(uint80 => Round) private _rounds;

    event AnswerUpdated(int256 indexed current, uint256 indexed roundId, uint256 updatedAt);

    error NotMirror();
    error ZeroAddress();
    error NoRound(uint80 roundId);
    error FutureTimestamp(uint256 updatedAt);
    error ZeroTimestamp();

    constructor(address mirror_, uint8 decimals_, string memory description_) {
        if (mirror_ == address(0)) revert ZeroAddress();
        mirror = mirror_;
        decimals = decimals_;
        description = description_;
    }

    function version() external pure returns (uint256) {
        return 1;
    }

    /// @notice New round with the mainnet answer and its mainnet update time (must not be in the future).
    function set(int256 answer, uint256 updatedAt) external {
        if (msg.sender != mirror) revert NotMirror();
        if (updatedAt == 0) revert ZeroTimestamp();
        if (updatedAt > block.timestamp) revert FutureTimestamp(updatedAt);
        uint80 id = latestRound + 1;
        latestRound = id;
        _rounds[id] = Round(answer, updatedAt);
        emit AnswerUpdated(answer, id, updatedAt);
    }

    function getRoundData(uint80 roundId) public view returns (uint80, int256, uint256, uint256, uint80) {
        Round memory r = _rounds[roundId];
        if (r.updatedAt == 0) revert NoRound(roundId);
        return (roundId, r.answer, r.updatedAt, r.updatedAt, roundId);
    }

    function latestRoundData() external view returns (uint80, int256, uint256, uint256, uint80) {
        return getRoundData(latestRound);
    }
}
