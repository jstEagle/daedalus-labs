// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Test} from "./FoundryTest.sol";
import {CovenantPolicy} from "../src/CovenantPolicy.sol";
import {HyperCoreSnapshot} from "../src/HyperCoreReaderAdapter.sol";
import {IERC20} from "../src/IERC20.sol";
import {MeritLineCreditVault} from "../src/MeritLineCreditVault.sol";
import {MockHyperCoreReader} from "../src/MockHyperCoreReader.sol";
import {MockUsdc} from "../src/MockUsdc.sol";
import {TraderRegistry} from "../src/TraderRegistry.sol";

contract MeritLineCreditVaultTest is Test {
    MockUsdc internal usdc;
    TraderRegistry internal registry;
    CovenantPolicy internal policy;
    MockHyperCoreReader internal reader;
    MeritLineCreditVault internal vault;

    address internal admin = address(this);
    address internal depositor = address(0xA11CE);
    address internal trader = address(0xB0B);
    bytes32 internal constant BTC = "BTC";
    uint256 internal covenantId;

    function setUp() public {
        usdc = new MockUsdc();
        registry = new TraderRegistry(admin);
        policy = new CovenantPolicy(admin);
        reader = new MockHyperCoreReader();
        vault = new MeritLineCreditVault(IERC20(address(usdc)), registry, policy, reader, admin);

        covenantId = policy.createCovenant({
            maxLeverageBps: 30000,
            maxSingleMarketExposure: 250_000e6,
            minLiquidationBufferBps: 1_500,
            maxDailyLoss: 5_000e6,
            maxSnapshotAgeSeconds: 120
        });

        usdc.mint(depositor, 1_000_000e6);
        vm.startPrank(depositor);
        usdc.approve(address(vault), type(uint256).max);
        vault.deposit(MeritLineCreditVault.Tranche.Senior, 700_000e6);
        vault.deposit(MeritLineCreditVault.Tranche.Junior, 300_000e6);
        vm.stopPrank();

        registry.approveTrader(trader, keccak256("mock-performance-report"));
        reader.setSnapshot(
            trader,
            BTC,
            HyperCoreSnapshot({
                positionNotional: 150_000e6,
                leverageBps: 25000,
                liquidationBufferBps: 2_000,
                dailyPnl: -1_200e6,
                observedAt: uint64(block.timestamp)
            })
        );
        vault.approveCreditLine(trader, 200_000e6, covenantId, BTC);
    }

    function testDepositTracksTranches() public view {
        assertEq(vault.totalSeniorShares(), 700_000e6);
        assertEq(vault.totalJuniorShares(), 300_000e6);
        assertEq(vault.totalDeposits(), 1_000_000e6);
    }

    function testAllocateCreditWhenCovenantsPass() public {
        vault.allocateCredit(trader, 120_000e6);

        (, uint256 outstanding,,,) = vault.creditLines(trader);
        assertEq(outstanding, 120_000e6);
        assertEq(usdc.balanceOf(trader), 120_000e6);
    }

    function testRejectsAllocationAboveLine() public {
        vm.expectRevert(MeritLineCreditVault.ExceedsCreditLimit.selector);
        vault.allocateCredit(trader, 210_000e6);
    }

    function testRejectsAllocationWhenLeverageBreachesCovenant() public {
        reader.setSnapshot(
            trader,
            BTC,
            HyperCoreSnapshot({
                positionNotional: 150_000e6,
                leverageBps: 35000,
                liquidationBufferBps: 2_000,
                dailyPnl: 0,
                observedAt: uint64(block.timestamp)
            })
        );

        vm.expectRevert(MeritLineCreditVault.CovenantBreached.selector);
        vault.allocateCredit(trader, 10_000e6);
    }

    function testRejectsAllocationWhenSnapshotIsStale() public {
        vm.warp(1_000);
        reader.setSnapshot(
            trader,
            BTC,
            HyperCoreSnapshot({
                positionNotional: 150_000e6,
                leverageBps: 25000,
                liquidationBufferBps: 2_000,
                dailyPnl: 0,
                observedAt: uint64(block.timestamp - 121)
            })
        );

        vm.expectRevert(MeritLineCreditVault.CovenantBreached.selector);
        vault.allocateCredit(trader, 10_000e6);
    }

    function testRejectsLineReductionBelowOutstanding() public {
        vault.allocateCredit(trader, 120_000e6);

        vm.expectRevert(MeritLineCreditVault.InvalidCreditLimit.selector);
        vault.approveCreditLine(trader, 100_000e6, covenantId, BTC);
    }

    function testRejectsZeroValueActions() public {
        vm.expectRevert(MeritLineCreditVault.ZeroAmount.selector);
        vault.allocateCredit(trader, 0);

        vm.startPrank(depositor);
        vm.expectRevert(MeritLineCreditVault.ZeroAmount.selector);
        vault.deposit(MeritLineCreditVault.Tranche.Senior, 0);
        vm.expectRevert(MeritLineCreditVault.ZeroAmount.selector);
        vault.withdraw(MeritLineCreditVault.Tranche.Senior, 0);
        vm.stopPrank();
    }

    function testRepayCreditReducesOutstanding() public {
        vault.allocateCredit(trader, 75_000e6);

        vm.startPrank(trader);
        usdc.approve(address(vault), 50_000e6);
        vault.repayCredit(50_000e6);
        vm.stopPrank();

        (, uint256 outstanding,,,) = vault.creditLines(trader);
        assertEq(outstanding, 25_000e6);
    }

    function testRevokedLineCannotAllocate() public {
        vault.revokeCredit(trader, "daily loss review");

        vm.expectRevert(MeritLineCreditVault.LineInactive.selector);
        vault.allocateCredit(trader, 1);
    }
}
