// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {BasisVault} from "../src/BasisVault.sol";
import {CurveCarryNoteIssuer} from "../src/CurveCarryNoteIssuer.sol";
import {HyperCoreFundingAdapter} from "../src/HyperCoreFundingAdapter.sol";
import {MockERC20} from "../src/MockERC20.sol";
import {MockHyperCoreFundingAdapter} from "../src/HyperCoreFundingAdapter.sol";

interface Vm {
    function expectRevert(bytes4 selector) external;
    function expectRevert(bytes calldata data) external;
    function prank(address sender) external;
    function startPrank(address sender) external;
    function stopPrank() external;
    function warp(uint256 timestamp) external;
}

contract CurveCarryTest {
    Vm internal constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));
    MockERC20 internal usdc;
    MockHyperCoreFundingAdapter internal adapter;
    BasisVault internal vault;
    CurveCarryNoteIssuer internal issuer;
    bytes32 internal constant ETH_PERP = keccak256("ETH-PERP");
    address internal alice = address(0xA11CE);
    address internal keeper = address(0xBEEF);
    uint256 internal seriesId;

    function setUp() public {
        usdc = new MockERC20("Mock USDC", "mUSDC", 6);
        adapter = new MockHyperCoreFundingAdapter();
        vault = new BasisVault(usdc, adapter, ETH_PERP);
        issuer = new CurveCarryNoteIssuer(usdc);
        seriesId = issuer.createSeries(uint64(block.timestamp + 30 days), 650, 250, 100_000e6);
        usdc.mint(alice, 25_000e6);
        usdc.mint(keeper, 25_000e6);
    }

    function testBasisVaultDepositsAndReadsAdapterSnapshot() public {
        vm.startPrank(alice);
        usdc.approve(address(vault), 10_000e6);
        uint256 shares = vault.deposit(10_000e6, alice);
        vm.stopPrank();

        assertEq(shares, 10_000e6);
        assertEq(vault.totalAssets(), 10_000e6);

        adapter.setSnapshot(ETH_PERP, int256(120), int256(-18), 9_500e6);
        vault.accrueFunding();

        assertEq(vault.cumulativeFundingPpm(), 120);
        assertEq(vault.latestBasisPpm(), -18);
        assertEq(vault.latestPositionNotional(), 9_500e6);
    }

    function testBasisVaultRejectsZeroDepositReceiver() public {
        vm.startPrank(alice);
        usdc.approve(address(vault), 1_000e6);
        vm.expectRevert(BasisVault.InvalidAddress.selector);
        vault.deposit(1_000e6, address(0));
        vm.stopPrank();
    }

    function testProductionAdapterAcceptsAuthorizedHyperCoreReporter() public {
        HyperCoreFundingAdapter productionAdapter = new HyperCoreFundingAdapter(keeper, 1 hours);

        vm.prank(keeper);
        productionAdapter.publishSnapshot(ETH_PERP, int256(95), int256(12), 8_750e6);

        assertEq(productionAdapter.latestFundingRatePpm(ETH_PERP), 95);
        assertEq(productionAdapter.latestBasisPpm(ETH_PERP), 12);
        assertEq(productionAdapter.latestPositionNotional(ETH_PERP), 8_750e6);
    }

    function testProductionAdapterRejectsUnauthorizedAndStaleSnapshots() public {
        HyperCoreFundingAdapter productionAdapter = new HyperCoreFundingAdapter(keeper, 1 hours);

        vm.expectRevert(HyperCoreFundingAdapter.NotReporter.selector);
        productionAdapter.publishSnapshot(ETH_PERP, int256(95), int256(12), 8_750e6);

        vm.prank(keeper);
        productionAdapter.publishSnapshot(ETH_PERP, int256(95), int256(12), 8_750e6);

        vm.warp(block.timestamp + 2 hours);
        vm.expectRevert(abi.encodeWithSelector(HyperCoreFundingAdapter.StaleSnapshot.selector, ETH_PERP, uint64(1)));
        productionAdapter.latestFundingRatePpm(ETH_PERP);
    }

    function testIssueMintsFixedAndFloatingNotes() public {
        _issue(alice, 1_000e6);
        (address fixedNote, address floatingNote) = issuer.seriesTokens(seriesId);

        assertEq(MockERC20(fixedNote).balanceOf(alice), 1_000e6);
        assertEq(MockERC20(floatingNote).balanceOf(alice), 1_000e6);
        (,,,, uint256 issued, uint256 fixedOutstanding,,,,) = issuer.series(seriesId);
        assertEq(issued, 1_000e6);
        assertEq(fixedOutstanding, 1_000e6);
    }

    function testIssueRejectsZeroReceivers() public {
        vm.startPrank(alice);
        usdc.approve(address(issuer), 1_000e6);
        vm.expectRevert(CurveCarryNoteIssuer.InvalidAddress.selector);
        issuer.issue(seriesId, 1_000e6, address(0), alice);
        vm.expectRevert(CurveCarryNoteIssuer.InvalidAddress.selector);
        issuer.issue(seriesId, 1_000e6, alice, address(0));
        vm.stopPrank();
    }

    function testCreateSeriesRejectsImpossibleTerms() public {
        vm.expectRevert(CurveCarryNoteIssuer.InvalidSeriesTerms.selector);
        issuer.createSeries(uint64(block.timestamp + 7 days), 9_500, 750, 10_000e6);

        vm.expectRevert(CurveCarryNoteIssuer.InvalidSeriesTerms.selector);
        issuer.createSeries(uint64(block.timestamp + 7 days), 10_001, 0, 10_000e6);
    }

    function testPreviewFixedRedemptionIncludesReserveRequirement() public {
        _issue(alice, 1_000e6);

        (uint256 principalOut, uint256 couponOut, uint256 reserveFloor, uint256 totalRequired) =
            issuer.previewFixedRedemption(seriesId, 1_000e6);

        assertEq(principalOut, 1_000e6);
        assertEq(couponOut, 65e6);
        assertEq(reserveFloor, 25e6);
        assertEq(totalRequired, 90e6);
    }

    function testFixedRedemptionRequiresMaturity() public {
        _issue(alice, 1_000e6);
        vm.expectRevert(CurveCarryNoteIssuer.SeriesNotMatured.selector);
        vm.prank(alice);
        issuer.redeemFixed(seriesId, 1_000e6);
    }

    function testFixedRedemptionPaysCouponAfterReserveCheck() public {
        _issue(alice, 1_000e6);
        _depositFunding(keeper, 100e6);
        vm.warp(block.timestamp + 31 days);

        uint256 beforeBalance = usdc.balanceOf(alice);
        vm.prank(alice);
        issuer.redeemFixed(seriesId, 1_000e6);

        assertEq(usdc.balanceOf(alice) - beforeBalance, 1_065e6);
    }

    function testReserveShortfallBlocksFixedRedemption() public {
        _issue(alice, 1_000e6);
        _depositFunding(keeper, 70e6);
        vm.warp(block.timestamp + 31 days);

        vm.expectRevert(abi.encodeWithSelector(CurveCarryNoteIssuer.ReserveShortfall.selector, 70e6, 90e6));
        vm.prank(alice);
        issuer.redeemFixed(seriesId, 1_000e6);
    }

    function testFloatingResidualRedeemsAfterFixedNotes() public {
        _issue(alice, 1_000e6);
        _depositFunding(keeper, 165e6);
        vm.warp(block.timestamp + 31 days);

        vm.prank(alice);
        issuer.redeemFixed(seriesId, 1_000e6);

        uint256 beforeBalance = usdc.balanceOf(alice);
        vm.prank(alice);
        issuer.redeemFloating(seriesId, 1_000e6);

        assertEq(usdc.balanceOf(alice) - beforeBalance, 100e6);
    }

    function testFloatingCannotRedeemBeforeFixedNotes() public {
        _issue(alice, 1_000e6);
        _depositFunding(keeper, 165e6);
        vm.warp(block.timestamp + 31 days);

        vm.expectRevert(CurveCarryNoteIssuer.FixedNotesOutstanding.selector);
        vm.prank(alice);
        issuer.redeemFloating(seriesId, 1_000e6);
    }

    function testCapExceededBlocksIssuance() public {
        uint256 cappedSeries = issuer.createSeries(uint64(block.timestamp + 7 days), 400, 100, 500e6);
        vm.startPrank(alice);
        usdc.approve(address(issuer), 1_000e6);
        vm.expectRevert(CurveCarryNoteIssuer.CapExceeded.selector);
        issuer.issue(cappedSeries, 1_000e6, alice, alice);
        vm.stopPrank();
    }

    function _issue(address buyer, uint256 principal) internal {
        vm.startPrank(buyer);
        usdc.approve(address(issuer), principal);
        issuer.issue(seriesId, principal, buyer, buyer);
        vm.stopPrank();
    }

    function _depositFunding(address payer, uint256 amount) internal {
        vm.startPrank(payer);
        usdc.approve(address(issuer), amount);
        issuer.depositFunding(seriesId, amount);
        vm.stopPrank();
    }

    function assertEq(uint256 actual, uint256 expected) internal pure {
        require(actual == expected, "assertEq(uint256)");
    }

    function assertEq(int256 actual, int256 expected) internal pure {
        require(actual == expected, "assertEq(int256)");
    }
}
