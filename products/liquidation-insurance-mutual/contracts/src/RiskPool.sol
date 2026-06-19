// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import "./IERC20.sol";

contract RiskPool {
    IERC20 public immutable asset;
    address public owner;
    address public policyManager;
    uint256 public totalDeposits;
    uint256 public totalShares;
    uint256 public lockedCapital;

    mapping(address => uint256) public lpShares;

    event Deposited(address indexed provider, uint256 amount);
    event Withdrawn(address indexed provider, uint256 amount);
    event PolicyManagerSet(address indexed policyManager);
    event CapitalLocked(uint256 amount);
    event CapitalReleased(uint256 amount);
    event PremiumRecorded(uint256 amount);
    event ClaimPaid(address indexed recipient, uint256 amount);

    error NotOwner();
    error NotPolicyManager();
    error InsufficientAvailableCapital();
    error InsufficientLpBalance();
    error ZeroAmount();

    constructor(IERC20 asset_) {
        asset = asset_;
        owner = msg.sender;
    }

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    modifier onlyPolicyManager() {
        if (msg.sender != policyManager) revert NotPolicyManager();
        _;
    }

    function setPolicyManager(address policyManager_) external onlyOwner {
        policyManager = policyManager_;
        emit PolicyManagerSet(policyManager_);
    }

    function availableCapital() public view returns (uint256) {
        return totalDeposits - lockedCapital;
    }

    function lpBalance(address provider) public view returns (uint256) {
        if (totalShares == 0) return 0;
        return (totalDeposits * lpShares[provider]) / totalShares;
    }

    function deposit(uint256 amount) external {
        if (amount == 0) revert ZeroAmount();
        uint256 shares = totalShares == 0 || totalDeposits == 0 ? amount : (amount * totalShares) / totalDeposits;
        if (shares == 0) revert ZeroAmount();
        require(asset.transferFrom(msg.sender, address(this), amount), "TRANSFER_FAILED");
        totalDeposits += amount;
        totalShares += shares;
        lpShares[msg.sender] += shares;
        emit Deposited(msg.sender, amount);
    }

    function withdraw(uint256 amount) external {
        if (amount == 0) revert ZeroAmount();
        if (lpBalance(msg.sender) < amount) revert InsufficientLpBalance();
        if (availableCapital() < amount) revert InsufficientAvailableCapital();
        uint256 sharesToBurn = (amount * totalShares + totalDeposits - 1) / totalDeposits;
        lpShares[msg.sender] -= sharesToBurn;
        totalShares -= sharesToBurn;
        totalDeposits -= amount;
        require(asset.transfer(msg.sender, amount), "TRANSFER_FAILED");
        emit Withdrawn(msg.sender, amount);
    }

    function lockCapital(uint256 amount) external onlyPolicyManager {
        if (availableCapital() < amount) revert InsufficientAvailableCapital();
        lockedCapital += amount;
        emit CapitalLocked(amount);
    }

    function releaseCapital(uint256 amount) external onlyPolicyManager {
        require(lockedCapital >= amount, "LOCK_UNDERFLOW");
        lockedCapital -= amount;
        emit CapitalReleased(amount);
    }

    function recordPremium(uint256 amount) external onlyPolicyManager {
        if (amount == 0) revert ZeroAmount();
        totalDeposits += amount;
        emit PremiumRecorded(amount);
    }

    function payClaim(address recipient, uint256 amount) external onlyPolicyManager {
        require(lockedCapital >= amount, "CLAIM_EXCEEDS_LOCK");
        lockedCapital -= amount;
        totalDeposits -= amount;
        require(asset.transfer(recipient, amount), "TRANSFER_FAILED");
        emit ClaimPaid(recipient, amount);
    }
}
