// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Ownable} from "./Ownable.sol";

contract ForgePerpsFactory is Ownable {
    enum LaunchStatus {
        Draft,
        Review,
        Approved,
        Deployed,
        Halted
    }

    struct MarketConfig {
        string coin;
        uint8 szDecimals;
        uint32 marginTableId;
        uint64 notionalOiCap;
        bytes32 oracleId;
    }

    struct Launch {
        string dex;
        string fullName;
        uint64 collateralToken;
        address feeRecipient;
        LaunchStatus status;
        uint256 marketCount;
    }

    uint256 public nextLaunchId;
    uint256 public constant MIN_NOTIONAL_OI_CAP = 1_000_000;
    uint256 public constant MAX_MARKETS_PER_LAUNCH = 16;
    mapping(uint256 => Launch) public launches;
    mapping(uint256 => mapping(uint256 => MarketConfig)) public markets;

    event LaunchCreated(uint256 indexed launchId, string dex, string fullName);
    event MarketAdded(uint256 indexed launchId, uint256 indexed marketId, string coin);
    event LaunchStatusSet(uint256 indexed launchId, LaunchStatus status);

    error EmptyDex();
    error EmptyFullName();
    error EmptyMarket();
    error UnknownLaunch();
    error InvalidDexLength();
    error InvalidMarketConfig();
    error InvalidStatusTransition();
    error MaxMarketsReached();

    constructor(address initialOwner) Ownable(initialOwner) {}

    function createLaunch(string calldata dex, string calldata fullName, uint64 collateralToken, address feeRecipient)
        external
        onlyOwner
        returns (uint256 launchId)
    {
        if (bytes(dex).length == 0) revert EmptyDex();
        if (bytes(dex).length < 2 || bytes(dex).length > 4) revert InvalidDexLength();
        if (bytes(fullName).length == 0) revert EmptyFullName();
        if (feeRecipient == address(0)) revert ZeroAddress();

        launchId = nextLaunchId++;
        launches[launchId] = Launch({
            dex: dex,
            fullName: fullName,
            collateralToken: collateralToken,
            feeRecipient: feeRecipient,
            status: LaunchStatus.Draft,
            marketCount: 0
        });

        emit LaunchCreated(launchId, dex, fullName);
    }

    function addMarket(uint256 launchId, MarketConfig calldata market) external onlyOwner returns (uint256 marketId) {
        Launch storage launch = _launch(launchId);
        if (launch.status != LaunchStatus.Draft && launch.status != LaunchStatus.Review) {
            revert InvalidStatusTransition();
        }
        if (bytes(market.coin).length == 0) revert EmptyMarket();
        if (launch.marketCount >= MAX_MARKETS_PER_LAUNCH) revert MaxMarketsReached();
        if (market.marginTableId == 0 || market.notionalOiCap < MIN_NOTIONAL_OI_CAP || market.oracleId == bytes32(0)) {
            revert InvalidMarketConfig();
        }

        marketId = launch.marketCount++;
        markets[launchId][marketId] = market;
        emit MarketAdded(launchId, marketId, market.coin);
    }

    function setStatus(uint256 launchId, LaunchStatus status) external onlyOwner {
        Launch storage launch = _launch(launchId);
        if (!_isForwardTransition(launch.status, status)) revert InvalidStatusTransition();
        launch.status = status;
        emit LaunchStatusSet(launchId, status);
    }

    function _launch(uint256 launchId) private view returns (Launch storage launch) {
        launch = launches[launchId];
        if (bytes(launch.dex).length == 0) revert UnknownLaunch();
    }

    function _isForwardTransition(LaunchStatus current, LaunchStatus next) private pure returns (bool) {
        if (next == LaunchStatus.Halted) return current != LaunchStatus.Halted;
        if (current == LaunchStatus.Draft) return next == LaunchStatus.Review;
        if (current == LaunchStatus.Review) return next == LaunchStatus.Approved;
        if (current == LaunchStatus.Approved) return next == LaunchStatus.Deployed;
        return false;
    }
}
