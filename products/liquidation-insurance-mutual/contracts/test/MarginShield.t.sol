// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import "./Test.sol";
import "../src/ClaimsController.sol";
import "../src/HyperCoreTriggerAdapter.sol";
import "../src/MockUSDC.sol";
import "../src/PolicyManager.sol";
import "../src/ReportedHyperCoreTriggerAdapter.sol";
import "../src/RiskPool.sol";

contract MarginShieldTest is Test {
    MockUSDC usdc;
    RiskPool riskPool;
    ClaimsController claimsController;
    MockHyperCoreTriggerAdapter triggerAdapter;
    PolicyManager policyManager;

    address lp = address(0xA11CE);
    address secondLp = address(0xA11CE2);
    address trader = address(0xB0B);
    bytes32 btc = keccak256("BTC-PERP");

    function setUp() public {
        usdc = new MockUSDC();
        riskPool = new RiskPool(IERC20(address(usdc)));
        claimsController = new ClaimsController();
        triggerAdapter = new MockHyperCoreTriggerAdapter();
        policyManager = new PolicyManager(
            IERC20(address(usdc)), riskPool, claimsController, IHyperCoreTriggerAdapter(address(triggerAdapter))
        );
        riskPool.setPolicyManager(address(policyManager));
        claimsController.setPolicyManager(address(policyManager));

        usdc.mint(lp, 1_000_000e6);
        usdc.mint(secondLp, 1_000_000e6);
        usdc.mint(trader, 100_000e6);
        vm.prank(lp);
        usdc.approve(address(riskPool), type(uint256).max);
        vm.prank(secondLp);
        usdc.approve(address(riskPool), type(uint256).max);
        vm.prank(trader);
        usdc.approve(address(policyManager), type(uint256).max);
    }

    function testLpDepositAndPolicyPurchaseLocksPayoutCap() public {
        vm.prank(lp);
        riskPool.deposit(500_000e6);

        vm.prank(trader);
        uint256 policyId = policyManager.purchasePolicy(btc, 100_000e6, 60_000e8, 10_000e6, 1 days);

        PolicyManager.Policy memory policy = policyManager.getPolicy(policyId);
        assertEq(policy.holder, trader);
        assertEq(policy.premium, 250e6);
        assertEq(riskPool.lockedCapital(), 10_000e6);
        assertEq(usdc.balanceOf(address(riskPool)), 500_250e6);
    }

    function testClaimPaysHolderAndRecordsAuditTrail() public {
        vm.prank(lp);
        riskPool.deposit(500_000e6);
        vm.prank(trader);
        uint256 policyId = policyManager.purchasePolicy(btc, 100_000e6, 60_000e8, 10_000e6, 1 days);

        triggerAdapter.setMarketState(btc, 59_900e8, false);

        uint256 beforeBalance = usdc.balanceOf(trader);
        vm.prank(trader);
        policyManager.claim(policyId);

        assertEq(usdc.balanceOf(trader), beforeBalance + 10_000e6);
        assertEq(riskPool.lockedCapital(), 0);
        assertEq(claimsController.claimCount(), 1);
        ClaimsController.Claim memory claim = claimsController.getClaim(0);
        assertEq(claim.policyId, policyId);
        assertEq(claim.payout, 10_000e6);
        assertEq(claim.observedPrice, 59_900e8);
    }

    function testClaimRevertsWhenTriggerNotMet() public {
        vm.prank(lp);
        riskPool.deposit(500_000e6);
        vm.prank(trader);
        uint256 policyId = policyManager.purchasePolicy(btc, 100_000e6, 60_000e8, 10_000e6, 1 days);

        triggerAdapter.setMarketState(btc, 60_500e8, false);

        vm.prank(trader);
        vm.expectRevert();
        policyManager.claim(policyId);
    }

    function testExpiredPolicyReleasesCapital() public {
        vm.prank(lp);
        riskPool.deposit(500_000e6);
        vm.prank(trader);
        uint256 policyId = policyManager.purchasePolicy(btc, 100_000e6, 60_000e8, 10_000e6, 1 days);

        vm.warp(block.timestamp + 1 days + 1);
        policyManager.expire(policyId);

        assertEq(riskPool.lockedCapital(), 0);
        PolicyManager.Policy memory policy = policyManager.getPolicy(policyId);
        assertEq(uint8(policy.status), uint8(PolicyManager.PolicyStatus.Expired));
    }

    function testCannotOverbookPoolCapital() public {
        vm.prank(lp);
        riskPool.deposit(5_000e6);

        vm.prank(trader);
        vm.expectRevert(RiskPool.InsufficientAvailableCapital.selector);
        policyManager.purchasePolicy(btc, 100_000e6, 60_000e8, 10_000e6, 1 days);
    }

    function testLpCannotWithdrawLockedCapital() public {
        vm.prank(lp);
        riskPool.deposit(500_000e6);
        vm.prank(trader);
        policyManager.purchasePolicy(btc, 100_000e6, 60_000e8, 10_000e6, 1 days);

        vm.prank(lp);
        vm.expectRevert(RiskPool.InsufficientAvailableCapital.selector);
        riskPool.withdraw(491_000e6);
    }

    function testClaimLossIsAllocatedAcrossPoolShares() public {
        vm.prank(lp);
        riskPool.deposit(300_000e6);
        vm.prank(secondLp);
        riskPool.deposit(200_000e6);

        vm.prank(trader);
        uint256 policyId = policyManager.purchasePolicy(btc, 100_000e6, 60_000e8, 10_000e6, 1 days);
        triggerAdapter.setMarketState(btc, 59_900e8, false);

        vm.prank(trader);
        policyManager.claim(policyId);

        assertEq(riskPool.totalDeposits(), 490_250e6);
        assertEq(riskPool.lpBalance(lp), 294_150e6);
        assertEq(riskPool.lpBalance(secondLp), 196_100e6);
    }

    function testStaleMarketStateBlocksClaim() public {
        vm.prank(lp);
        riskPool.deposit(500_000e6);
        vm.prank(trader);
        uint256 policyId = policyManager.purchasePolicy(btc, 100_000e6, 60_000e8, 10_000e6, 1 days);

        triggerAdapter.setMarketState(btc, 59_900e8, true);

        vm.prank(trader);
        vm.expectRevert();
        policyManager.claim(policyId);
    }

    function testNonHolderCannotClaimPolicy() public {
        vm.prank(lp);
        riskPool.deposit(500_000e6);
        vm.prank(trader);
        uint256 policyId = policyManager.purchasePolicy(btc, 100_000e6, 60_000e8, 10_000e6, 1 days);
        triggerAdapter.setMarketState(btc, 59_900e8, false);

        vm.expectRevert(PolicyManager.NotPolicyHolder.selector);
        policyManager.claim(policyId);
    }

    function testInvalidDurationQuoteReverts() public {
        vm.expectRevert(PolicyManager.InvalidPolicyTerms.selector);
        policyManager.quotePremium(10_000e6, 30 minutes);

        vm.expectRevert(PolicyManager.InvalidPolicyTerms.selector);
        policyManager.quotePremium(10_000e6, 8 days);
    }

    function testReportedAdapterClaimPathPaysHolder() public {
        ReportedHyperCoreTriggerAdapter reportedAdapter = new ReportedHyperCoreTriggerAdapter(address(this), 10 minutes);
        policyManager.setTriggerAdapter(IHyperCoreTriggerAdapter(address(reportedAdapter)));

        vm.prank(lp);
        riskPool.deposit(500_000e6);
        vm.prank(trader);
        uint256 policyId = policyManager.purchasePolicy(btc, 100_000e6, 60_000e8, 10_000e6, 1 days);

        reportedAdapter.reportObservation(btc, trader, 59_900e8, block.timestamp);

        uint256 beforeBalance = usdc.balanceOf(trader);
        vm.prank(trader);
        policyManager.claim(policyId);

        assertEq(usdc.balanceOf(trader), beforeBalance + 10_000e6);
        assertEq(claimsController.claimCount(), 1);
    }

    function testReportedAdapterRejectsUnauthorizedReporter() public {
        ReportedHyperCoreTriggerAdapter reportedAdapter = new ReportedHyperCoreTriggerAdapter(address(this), 10 minutes);

        vm.prank(trader);
        vm.expectRevert(ReportedHyperCoreTriggerAdapter.NotReporter.selector);
        reportedAdapter.reportObservation(btc, trader, 59_900e8, block.timestamp);
    }

    function testReportedAdapterBlocksStaleObservationClaim() public {
        ReportedHyperCoreTriggerAdapter reportedAdapter = new ReportedHyperCoreTriggerAdapter(address(this), 10 minutes);
        policyManager.setTriggerAdapter(IHyperCoreTriggerAdapter(address(reportedAdapter)));

        vm.prank(lp);
        riskPool.deposit(500_000e6);
        vm.prank(trader);
        uint256 policyId = policyManager.purchasePolicy(btc, 100_000e6, 60_000e8, 10_000e6, 1 days);

        reportedAdapter.reportObservation(btc, trader, 59_900e8, block.timestamp);
        vm.warp(block.timestamp + 11 minutes);

        vm.prank(trader);
        vm.expectRevert();
        policyManager.claim(policyId);
    }
}
