// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

interface IHyperCoreFundingAdapter {
    function latestFundingRatePpm(bytes32 market) external view returns (int256);
    function latestBasisPpm(bytes32 market) external view returns (int256);
    function latestPositionNotional(bytes32 market) external view returns (uint256);
}

contract HyperCoreFundingAdapter is IHyperCoreFundingAdapter {
    struct MarketSnapshot {
        int256 fundingRatePpm;
        int256 basisPpm;
        uint256 positionNotional;
        uint64 updatedAt;
    }

    address public owner;
    address public reporter;
    uint64 public maxStaleness;
    mapping(bytes32 => MarketSnapshot) public snapshots;

    event ReporterUpdated(address indexed reporter);
    event MaxStalenessUpdated(uint64 maxStaleness);
    event SnapshotPublished(bytes32 indexed market, int256 fundingRatePpm, int256 basisPpm, uint256 positionNotional);

    error NotOwner();
    error NotReporter();
    error InvalidAddress();
    error InvalidMarket();
    error StaleSnapshot(bytes32 market, uint64 updatedAt);

    constructor(address reporter_, uint64 maxStaleness_) {
        if (reporter_ == address(0)) revert InvalidAddress();
        owner = msg.sender;
        reporter = reporter_;
        maxStaleness = maxStaleness_;
    }

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    modifier onlyReporter() {
        if (msg.sender != reporter) revert NotReporter();
        _;
    }

    function setReporter(address reporter_) external onlyOwner {
        if (reporter_ == address(0)) revert InvalidAddress();
        reporter = reporter_;
        emit ReporterUpdated(reporter_);
    }

    function setMaxStaleness(uint64 maxStaleness_) external onlyOwner {
        maxStaleness = maxStaleness_;
        emit MaxStalenessUpdated(maxStaleness_);
    }

    function publishSnapshot(bytes32 market, int256 fundingRatePpm, int256 basisPpm, uint256 positionNotional)
        external
        onlyReporter
    {
        if (market == bytes32(0)) revert InvalidMarket();
        snapshots[market] = MarketSnapshot({
            fundingRatePpm: fundingRatePpm,
            basisPpm: basisPpm,
            positionNotional: positionNotional,
            updatedAt: uint64(block.timestamp)
        });
        emit SnapshotPublished(market, fundingRatePpm, basisPpm, positionNotional);
    }

    function latestFundingRatePpm(bytes32 market) external view returns (int256) {
        return _freshSnapshot(market).fundingRatePpm;
    }

    function latestBasisPpm(bytes32 market) external view returns (int256) {
        return _freshSnapshot(market).basisPpm;
    }

    function latestPositionNotional(bytes32 market) external view returns (uint256) {
        return _freshSnapshot(market).positionNotional;
    }

    function _freshSnapshot(bytes32 market) internal view returns (MarketSnapshot storage snapshot) {
        snapshot = snapshots[market];
        if (snapshot.updatedAt == 0) revert InvalidMarket();
        if (maxStaleness != 0 && block.timestamp > snapshot.updatedAt + maxStaleness) {
            revert StaleSnapshot(market, snapshot.updatedAt);
        }
    }
}

contract MockHyperCoreFundingAdapter is IHyperCoreFundingAdapter {
    struct MarketSnapshot {
        int256 fundingRatePpm;
        int256 basisPpm;
        uint256 positionNotional;
        uint64 updatedAt;
    }

    mapping(bytes32 => MarketSnapshot) public snapshots;

    event SnapshotUpdated(bytes32 indexed market, int256 fundingRatePpm, int256 basisPpm, uint256 positionNotional);

    function setSnapshot(bytes32 market, int256 fundingRatePpm, int256 basisPpm, uint256 positionNotional) external {
        snapshots[market] = MarketSnapshot({
            fundingRatePpm: fundingRatePpm,
            basisPpm: basisPpm,
            positionNotional: positionNotional,
            updatedAt: uint64(block.timestamp)
        });
        emit SnapshotUpdated(market, fundingRatePpm, basisPpm, positionNotional);
    }

    function latestFundingRatePpm(bytes32 market) external view returns (int256) {
        return snapshots[market].fundingRatePpm;
    }

    function latestBasisPpm(bytes32 market) external view returns (int256) {
        return snapshots[market].basisPpm;
    }

    function latestPositionNotional(bytes32 market) external view returns (uint256) {
        return snapshots[market].positionNotional;
    }
}
