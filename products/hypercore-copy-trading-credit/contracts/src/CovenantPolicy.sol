// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {HyperCoreSnapshot} from "./HyperCoreReaderAdapter.sol";

contract CovenantPolicy {
    error NotAdmin();
    error CovenantMissing();

    struct Covenant {
        uint256 maxLeverageBps;
        uint256 maxSingleMarketExposure;
        uint256 minLiquidationBufferBps;
        uint256 maxDailyLoss;
        uint64 maxSnapshotAgeSeconds;
        bool active;
    }

    address public immutable admin;
    uint256 public nextCovenantId = 1;
    mapping(uint256 => Covenant) public covenants;

    event CovenantCreated(uint256 indexed covenantId);
    event CovenantDisabled(uint256 indexed covenantId);

    modifier onlyAdmin() {
        if (msg.sender != admin) revert NotAdmin();
        _;
    }

    constructor(address admin_) {
        admin = admin_;
    }

    function createCovenant(
        uint256 maxLeverageBps,
        uint256 maxSingleMarketExposure,
        uint256 minLiquidationBufferBps,
        uint256 maxDailyLoss,
        uint64 maxSnapshotAgeSeconds
    ) external onlyAdmin returns (uint256 covenantId) {
        covenantId = nextCovenantId++;
        covenants[covenantId] = Covenant({
            maxLeverageBps: maxLeverageBps,
            maxSingleMarketExposure: maxSingleMarketExposure,
            minLiquidationBufferBps: minLiquidationBufferBps,
            maxDailyLoss: maxDailyLoss,
            maxSnapshotAgeSeconds: maxSnapshotAgeSeconds,
            active: true
        });
        emit CovenantCreated(covenantId);
    }

    function disableCovenant(uint256 covenantId) external onlyAdmin {
        if (!covenants[covenantId].active) revert CovenantMissing();
        covenants[covenantId].active = false;
        emit CovenantDisabled(covenantId);
    }

    function checkSnapshot(uint256 covenantId, HyperCoreSnapshot memory snap) external view returns (bool) {
        Covenant memory c = covenants[covenantId];
        if (!c.active) revert CovenantMissing();
        if (snap.observedAt == 0) return false;
        if (snap.observedAt > block.timestamp) return false;
        if (block.timestamp - snap.observedAt > c.maxSnapshotAgeSeconds) return false;
        if (snap.leverageBps > c.maxLeverageBps) return false;
        if (snap.positionNotional > c.maxSingleMarketExposure) return false;
        if (snap.liquidationBufferBps < c.minLiquidationBufferBps) return false;
        if (snap.dailyPnl < 0 && uint256(-snap.dailyPnl) > c.maxDailyLoss) return false;
        return true;
    }
}
