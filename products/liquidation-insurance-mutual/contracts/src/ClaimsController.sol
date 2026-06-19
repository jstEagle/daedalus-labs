// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

contract ClaimsController {
    address public owner;
    address public policyManager;

    struct Claim {
        uint256 policyId;
        address claimant;
        uint256 payout;
        uint256 observedPrice;
        uint256 timestamp;
        string reason;
    }

    Claim[] private claims;

    event PolicyManagerSet(address indexed policyManager);
    event ClaimRecorded(
        uint256 indexed claimId,
        uint256 indexed policyId,
        address indexed claimant,
        uint256 payout,
        uint256 observedPrice,
        string reason
    );

    error NotOwner();
    error NotPolicyManager();

    constructor() {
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

    function recordClaim(
        uint256 policyId,
        address claimant,
        uint256 payout,
        uint256 observedPrice,
        string calldata reason
    ) external onlyPolicyManager returns (uint256 claimId) {
        claimId = claims.length;
        claims.push(
            Claim({
                policyId: policyId,
                claimant: claimant,
                payout: payout,
                observedPrice: observedPrice,
                timestamp: block.timestamp,
                reason: reason
            })
        );
        emit ClaimRecorded(claimId, policyId, claimant, payout, observedPrice, reason);
    }

    function claimCount() external view returns (uint256) {
        return claims.length;
    }

    function getClaim(uint256 claimId) external view returns (Claim memory) {
        return claims[claimId];
    }
}
