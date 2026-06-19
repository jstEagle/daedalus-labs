// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {MockERC20} from "./MockERC20.sol";
import {IHyperCoreFundingAdapter} from "./HyperCoreFundingAdapter.sol";

contract BasisVault {
    MockERC20 public immutable asset;
    IHyperCoreFundingAdapter public fundingAdapter;
    bytes32 public market;
    address public owner;
    uint256 public totalShares;
    int256 public cumulativeFundingPpm;
    int256 public latestBasisPpm;
    uint256 public latestPositionNotional;

    mapping(address => uint256) public balanceOf;

    event Deposit(address indexed caller, address indexed receiver, uint256 assets, uint256 shares);
    event Withdraw(address indexed caller, address indexed receiver, uint256 assets, uint256 shares);
    event AdapterUpdated(address indexed adapter);
    event FundingAccrued(bytes32 indexed market, int256 fundingRatePpm, int256 basisPpm, uint256 notional);

    error NotOwner();
    error InvalidAmount();
    error InvalidAddress();
    error InsufficientShares();

    constructor(MockERC20 asset_, IHyperCoreFundingAdapter fundingAdapter_, bytes32 market_) {
        if (address(asset_) == address(0) || address(fundingAdapter_) == address(0) || market_ == bytes32(0)) {
            revert InvalidAddress();
        }
        asset = asset_;
        fundingAdapter = fundingAdapter_;
        market = market_;
        owner = msg.sender;
    }

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    function totalAssets() public view returns (uint256) {
        return asset.balanceOf(address(this));
    }

    function convertToShares(uint256 assets) public view returns (uint256) {
        uint256 supply = totalShares;
        uint256 assetsBefore = totalAssets();
        if (supply == 0 || assetsBefore == 0) return assets;
        return (assets * supply) / assetsBefore;
    }

    function convertToAssets(uint256 shares) public view returns (uint256) {
        uint256 supply = totalShares;
        if (supply == 0) return shares;
        return (shares * totalAssets()) / supply;
    }

    function deposit(uint256 assets, address receiver) external returns (uint256 shares) {
        if (assets == 0) revert InvalidAmount();
        if (receiver == address(0)) revert InvalidAddress();
        shares = convertToShares(assets);
        if (shares == 0) revert InvalidAmount();
        require(asset.transferFrom(msg.sender, address(this), assets), "TRANSFER_FROM");
        totalShares += shares;
        balanceOf[receiver] += shares;
        emit Deposit(msg.sender, receiver, assets, shares);
    }

    function withdraw(uint256 shares, address receiver) external returns (uint256 assets) {
        if (shares == 0) revert InvalidAmount();
        if (receiver == address(0)) revert InvalidAddress();
        if (balanceOf[msg.sender] < shares) revert InsufficientShares();
        assets = convertToAssets(shares);
        balanceOf[msg.sender] -= shares;
        totalShares -= shares;
        require(asset.transfer(receiver, assets), "TRANSFER");
        emit Withdraw(msg.sender, receiver, assets, shares);
    }

    function setFundingAdapter(IHyperCoreFundingAdapter adapter) external onlyOwner {
        if (address(adapter) == address(0)) revert InvalidAddress();
        fundingAdapter = adapter;
        emit AdapterUpdated(address(adapter));
    }

    function accrueFunding() external {
        int256 fundingRatePpm = fundingAdapter.latestFundingRatePpm(market);
        int256 basisPpm = fundingAdapter.latestBasisPpm(market);
        uint256 notional = fundingAdapter.latestPositionNotional(market);
        cumulativeFundingPpm += fundingRatePpm;
        latestBasisPpm = basisPpm;
        latestPositionNotional = notional;
        emit FundingAccrued(market, fundingRatePpm, basisPpm, notional);
    }
}
