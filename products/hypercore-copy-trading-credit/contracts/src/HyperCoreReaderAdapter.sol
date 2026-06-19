// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

struct HyperCoreSnapshot {
    uint256 positionNotional;
    uint256 leverageBps;
    uint256 liquidationBufferBps;
    int256 dailyPnl;
    uint64 observedAt;
}

interface IHyperCoreReaderAdapter {
    function snapshot(address trader, bytes32 market) external view returns (HyperCoreSnapshot memory);
}
