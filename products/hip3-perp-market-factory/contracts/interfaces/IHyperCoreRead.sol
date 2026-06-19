// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

interface IHyperCoreRead {
    function readPerpOraclePrice(uint32 asset) external view returns (uint256 price);
    function readL1BlockNumber() external view returns (uint256 blockNumber);
}
