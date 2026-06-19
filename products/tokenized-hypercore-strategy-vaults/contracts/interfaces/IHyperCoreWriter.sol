// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

interface IHyperCoreWriter {
    function writeAction(bytes calldata action) external returns (bytes32 actionId);
}
