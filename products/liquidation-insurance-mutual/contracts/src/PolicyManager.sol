// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import "./ClaimsController.sol";
import "./HyperCoreTriggerAdapter.sol";
import "./IERC20.sol";
import "./RiskPool.sol";

contract PolicyManager {
    enum PolicyStatus {
        None,
        Active,
        Claimed,
        Expired
    }

    struct Policy {
        address holder;
        bytes32 market;
        uint256 protectedNotional;
        uint256 liquidationPrice;
        uint256 premium;
        uint256 payoutCap;
        uint256 startTime;
        uint256 expiry;
        PolicyStatus status;
    }

    IERC20 public immutable asset;
    RiskPool public immutable riskPool;
    ClaimsController public immutable claimsController;
    IHyperCoreTriggerAdapter public triggerAdapter;
    address public owner;
    uint256 public nextPolicyId = 1;
    uint256 public minDuration = 1 hours;
    uint256 public maxDuration = 7 days;
    uint256 public premiumBps = 250;

    mapping(uint256 => Policy) public policies;

    event TriggerAdapterSet(address indexed triggerAdapter);
    event PremiumBpsSet(uint256 premiumBps);
    event PolicyPurchased(
        uint256 indexed policyId,
        address indexed holder,
        bytes32 indexed market,
        uint256 premium,
        uint256 payoutCap,
        uint256 expiry
    );
    event PolicyClaimed(uint256 indexed policyId, address indexed holder, uint256 payout, uint256 observedPrice);
    event PolicyExpired(uint256 indexed policyId);

    error NotOwner();
    error InvalidPolicyTerms();
    error NotPolicyHolder();
    error PolicyNotActive();
    error TriggerNotMet(string reason);

    constructor(
        IERC20 asset_,
        RiskPool riskPool_,
        ClaimsController claimsController_,
        IHyperCoreTriggerAdapter triggerAdapter_
    ) {
        asset = asset_;
        riskPool = riskPool_;
        claimsController = claimsController_;
        triggerAdapter = triggerAdapter_;
        owner = msg.sender;
    }

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    function setTriggerAdapter(IHyperCoreTriggerAdapter triggerAdapter_) external onlyOwner {
        triggerAdapter = triggerAdapter_;
        emit TriggerAdapterSet(address(triggerAdapter_));
    }

    function setPremiumBps(uint256 premiumBps_) external onlyOwner {
        require(premiumBps_ > 0 && premiumBps_ <= 2_000, "PREMIUM_OUT_OF_RANGE");
        premiumBps = premiumBps_;
        emit PremiumBpsSet(premiumBps_);
    }

    function quotePremium(uint256 payoutCap, uint256 duration) public view returns (uint256) {
        if (duration < minDuration || duration > maxDuration || payoutCap == 0) revert InvalidPolicyTerms();
        uint256 durationScaledBps = (premiumBps * duration) / 1 days;
        if (durationScaledBps < 50) durationScaledBps = 50;
        return (payoutCap * durationScaledBps) / 10_000;
    }

    function purchasePolicy(
        bytes32 market,
        uint256 protectedNotional,
        uint256 liquidationPrice,
        uint256 payoutCap,
        uint256 duration
    ) external returns (uint256 policyId) {
        if (market == bytes32(0) || protectedNotional == 0 || liquidationPrice == 0) {
            revert InvalidPolicyTerms();
        }
        uint256 premium = quotePremium(payoutCap, duration);
        uint256 expiry = block.timestamp + duration;

        riskPool.lockCapital(payoutCap);
        require(asset.transferFrom(msg.sender, address(riskPool), premium), "PREMIUM_TRANSFER_FAILED");
        riskPool.recordPremium(premium);

        policyId = nextPolicyId++;
        policies[policyId] = Policy({
            holder: msg.sender,
            market: market,
            protectedNotional: protectedNotional,
            liquidationPrice: liquidationPrice,
            premium: premium,
            payoutCap: payoutCap,
            startTime: block.timestamp,
            expiry: expiry,
            status: PolicyStatus.Active
        });

        emit PolicyPurchased(policyId, msg.sender, market, premium, payoutCap, expiry);
    }

    function getPolicy(uint256 policyId) external view returns (Policy memory) {
        return policies[policyId];
    }

    function claim(uint256 policyId) external {
        Policy storage policy = policies[policyId];
        if (policy.status != PolicyStatus.Active) revert PolicyNotActive();
        if (policy.holder != msg.sender) revert NotPolicyHolder();

        (bool triggered, uint256 observedPrice, string memory reason) =
            triggerAdapter.triggerMet(policy.market, policy.holder, policy.liquidationPrice, policy.expiry);
        if (!triggered) revert TriggerNotMet(reason);

        policy.status = PolicyStatus.Claimed;
        riskPool.payClaim(policy.holder, policy.payoutCap);
        claimsController.recordClaim(policyId, policy.holder, policy.payoutCap, observedPrice, reason);
        emit PolicyClaimed(policyId, policy.holder, policy.payoutCap, observedPrice);
    }

    function expire(uint256 policyId) external {
        Policy storage policy = policies[policyId];
        if (policy.status != PolicyStatus.Active) revert PolicyNotActive();
        require(block.timestamp > policy.expiry, "NOT_EXPIRED");
        policy.status = PolicyStatus.Expired;
        riskPool.releaseCapital(policy.payoutCap);
        emit PolicyExpired(policyId);
    }
}
