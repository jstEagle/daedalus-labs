// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

interface IHyperCoreReader {
    struct PositionSnapshot {
        bytes32 market;
        int256 basePosition;
        int256 quotePosition;
        uint256 oraclePrice;
        uint256 marginUsed;
    }

    function accountEquity(address vault) external view returns (uint256);
    function position(address vault, bytes32 market) external view returns (PositionSnapshot memory);
}
