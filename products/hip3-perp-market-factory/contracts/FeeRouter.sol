// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Ownable} from "./Ownable.sol";

contract FeeRouter is Ownable {
    struct Split {
        address recipient;
        uint16 bps;
    }

    Split[] public splits;
    bool private distributing;

    event SplitsUpdated(uint256 count);
    event FeesReceived(address indexed payer, uint256 amount);
    event FeesDistributed(uint256 amount);

    error InvalidBps();
    error InvalidRecipient();
    error NoSplits();
    error ReentrantDistribution();
    error TransferFailed();

    constructor(address initialOwner, Split[] memory initialSplits) Ownable(initialOwner) {
        _setSplits(initialSplits);
    }

    receive() external payable {
        emit FeesReceived(msg.sender, msg.value);
    }

    function splitCount() external view returns (uint256) {
        return splits.length;
    }

    function setSplits(Split[] calldata nextSplits) external onlyOwner {
        _clearSplits();
        for (uint256 i = 0; i < nextSplits.length; i++) {
            splits.push(nextSplits[i]);
        }
        _validateSplits();
        emit SplitsUpdated(nextSplits.length);
    }

    function distribute() external {
        if (distributing) revert ReentrantDistribution();
        uint256 balance = address(this).balance;
        if (balance == 0) return;

        distributing = true;
        uint256 sent;
        for (uint256 i = 0; i < splits.length; i++) {
            uint256 amount = i == splits.length - 1 ? balance - sent : (balance * splits[i].bps) / 10_000;
            sent += amount;
            (bool ok,) = splits[i].recipient.call{value: amount}("");
            if (!ok) revert TransferFailed();
        }
        distributing = false;

        emit FeesDistributed(balance);
    }

    function _setSplits(Split[] memory initialSplits) private {
        for (uint256 i = 0; i < initialSplits.length; i++) {
            splits.push(initialSplits[i]);
        }
        _validateSplits();
        emit SplitsUpdated(initialSplits.length);
    }

    function _validateSplits() private view {
        if (splits.length == 0) revert NoSplits();
        uint256 total;
        for (uint256 i = 0; i < splits.length; i++) {
            if (splits[i].recipient == address(0)) revert InvalidRecipient();
            total += splits[i].bps;
        }
        if (total != 10_000) revert InvalidBps();
    }

    function _clearSplits() private {
        while (splits.length > 0) {
            splits.pop();
        }
    }
}
