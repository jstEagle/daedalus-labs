// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {MockERC20} from "../contracts/MockERC20.sol";
import {MockHyperCoreAdapter} from "../contracts/MockHyperCoreAdapter.sol";
import {StrataCoreVault} from "../contracts/StrataCoreVault.sol";
import {IERC20Like} from "../contracts/interfaces/IERC20Like.sol";

interface Vm {
    function prank(address caller) external;
    function warp(uint256 timestamp) external;
}

contract StrataCoreVaultTest {
    Vm internal constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));

    MockERC20 internal asset;
    MockHyperCoreAdapter internal adapter;
    StrataCoreVault internal vault;

    address internal owner = address(this);
    address internal manager = address(0xBEEF);
    address internal guardian = address(0xCAFE);
    address internal feeRecipient = address(0xFEE);
    address internal alice = address(0xA11CE);
    address internal bob = address(0xB0B);
    bytes32 internal constant HYPE_PERP = keccak256("HYPE-PERP");
    bytes32 internal constant BTC_PERP = keccak256("BTC-PERP");

    function setUp() public {
        asset = new MockERC20("Mock USDC", "mUSDC", 6);
        adapter = new MockHyperCoreAdapter();
        vault = new StrataCoreVault({
            asset_: IERC20Like(address(asset)),
            hyperCoreReader_: adapter,
            hyperCoreWriter_: adapter,
            name_: "StrataCore HYPE Basis Vault",
            symbol_: "scHYPE-BASIS",
            manager_: manager,
            guardian_: guardian,
            feeRecipient_: feeRecipient,
            maxLeverageBps_: 15_000,
            maxOrderNotional_: 250_000e6,
            managementFeeBps_: 100
        });
        vault.setAllowedMarket(HYPE_PERP, true);

        asset.mint(alice, 1_000_000e6);
        vm.prank(alice);
        asset.approve(address(vault), type(uint256).max);
    }

    function testDepositMintsSharesOneToOneAtLaunch() public {
        vm.prank(alice);
        uint256 shares = vault.deposit(100_000e6, alice);

        _assertEq(shares, 100_000e6, "shares");
        _assertEq(vault.balanceOf(alice), 100_000e6, "alice shares");
        _assertEq(vault.totalAssets(), 100_000e6, "total assets");
    }

    function testWithdrawBurnsRoundedSharesAndTransfersAssets() public {
        vm.prank(alice);
        vault.deposit(100_000e6, alice);

        vm.prank(alice);
        uint256 burned = vault.withdraw(25_000e6, bob, alice);

        _assertEq(burned, 25_000e6, "burned");
        _assertEq(asset.balanceOf(bob), 25_000e6, "bob asset balance");
        _assertEq(vault.balanceOf(alice), 75_000e6, "remaining shares");
    }

    function testTotalAssetsIncludesHyperCoreReaderEquity() public {
        vm.prank(alice);
        vault.deposit(100_000e6, alice);
        adapter.setEquity(address(vault), 10_000e6);

        _assertEq(vault.totalAssets(), 110_000e6, "total with equity");
        _assertEq(vault.convertToAssets(10_000e6), 11_000e6, "share value");
    }

    function testManagementFeeMintsSharesToFeeRecipient() public {
        vm.prank(alice);
        vault.deposit(100_000e6, alice);

        vm.warp(block.timestamp + 365 days);
        uint256 minted = vault.accrueManagementFee();

        _assertEq(minted, 1_000e6, "minted fee shares");
        _assertEq(vault.balanceOf(feeRecipient), 1_000e6, "fee recipient shares");
    }

    function testManagerCanQueueAllowedAction() public {
        vm.prank(manager);
        bytes32 id = vault.queueManagerAction(HYPE_PERP, 75_000e6, 12_500, keccak256("rebalance"));

        (bytes32 market, uint256 notional, uint256 leverageBps, bytes32 actionHash, uint64 queuedAt) =
            vault.managerActions(id);
        _assertEq(uint256(market), uint256(HYPE_PERP), "market");
        _assertEq(notional, 75_000e6, "notional");
        _assertEq(leverageBps, 12_500, "leverage");
        _assertTrue(actionHash != bytes32(0), "action hash");
        _assertTrue(queuedAt > 0, "queued at");
    }

    function testManagerCanSubmitQueuedActionWhenHashMatches() public {
        bytes memory action = abi.encode("place-limit-order", HYPE_PERP, uint256(75_000e6));

        vm.prank(manager);
        bytes32 id = vault.queueManagerAction(HYPE_PERP, 75_000e6, 12_500, keccak256(action));

        vm.prank(manager);
        bytes32 coreWriterActionId = vault.submitQueuedCoreWriterAction(id, action);

        _assertTrue(coreWriterActionId != bytes32(0), "core writer action id");
        (,,, bytes32 actionHash, uint64 queuedAt) = vault.managerActions(id);
        _assertEq(uint256(actionHash), 0, "queued action deleted");
        _assertEq(uint256(queuedAt), 0, "queued timestamp deleted");
    }

    function testManagerCannotSubmitUnqueuedAction() public {
        bytes memory action = abi.encode("place-limit-order", HYPE_PERP, uint256(75_000e6));

        vm.prank(manager);
        (bool ok,) =
            address(vault).call(abi.encodeCall(vault.submitQueuedCoreWriterAction, (keccak256("missing"), action)));

        _assertTrue(!ok, "unqueued action must revert");
    }

    function testManagerCannotSubmitActionWithWrongPayload() public {
        bytes memory queuedAction = abi.encode("place-limit-order", HYPE_PERP, uint256(75_000e6));
        bytes memory submittedAction = abi.encode("place-limit-order", HYPE_PERP, uint256(250_000e6));

        vm.prank(manager);
        bytes32 id = vault.queueManagerAction(HYPE_PERP, 75_000e6, 12_500, keccak256(queuedAction));

        vm.prank(manager);
        (bool ok,) = address(vault).call(abi.encodeCall(vault.submitQueuedCoreWriterAction, (id, submittedAction)));

        _assertTrue(!ok, "mismatched payload must revert");
    }

    function testManagerActionRejectsUnallowedMarket() public {
        vm.prank(manager);
        (bool ok,) = address(vault)
            .call(abi.encodeCall(vault.queueManagerAction, (BTC_PERP, 75_000e6, 12_500, keccak256("rebalance"))));
        _assertTrue(!ok, "unallowed market must revert");
    }

    function testManagerActionRejectsExcessLeverage() public {
        vm.prank(manager);
        (bool ok,) = address(vault)
            .call(abi.encodeCall(vault.queueManagerAction, (HYPE_PERP, 75_000e6, 15_001, keccak256("rebalance"))));
        _assertTrue(!ok, "excess leverage must revert");
    }

    function testPauseBlocksDepositsAndManagerActions() public {
        vm.prank(guardian);
        vault.setPause(true);

        vm.prank(alice);
        (bool depositOk,) = address(vault).call(abi.encodeCall(vault.deposit, (10_000e6, alice)));
        _assertTrue(!depositOk, "paused deposit must revert");

        vm.prank(manager);
        (bool managerOk,) = address(vault)
            .call(abi.encodeCall(vault.queueManagerAction, (HYPE_PERP, 75_000e6, 12_500, keccak256("rebalance"))));
        _assertTrue(!managerOk, "paused manager action must revert");
    }

    function testEmergencyCloseBlocksDepositsAndActionsButAllowsWithdrawals() public {
        vm.prank(alice);
        vault.deposit(100_000e6, alice);

        vm.prank(guardian);
        vault.emergencyClose();

        vm.prank(alice);
        (bool depositOk,) = address(vault).call(abi.encodeCall(vault.deposit, (1_000e6, alice)));
        _assertTrue(!depositOk, "emergency deposit must revert");

        vm.prank(alice);
        uint256 burned = vault.withdraw(1_000e6, alice, alice);
        _assertEq(burned, 1_000e6, "emergency withdraw burned");

        vm.prank(manager);
        (bool managerOk,) = address(vault)
            .call(abi.encodeCall(vault.queueManagerAction, (HYPE_PERP, 75_000e6, 12_500, keccak256("rebalance"))));
        _assertTrue(!managerOk, "emergency manager action must revert");
    }

    function _assertEq(uint256 actual, uint256 expected, string memory label) internal pure {
        require(actual == expected, label);
    }

    function _assertTrue(bool value, string memory label) internal pure {
        require(value, label);
    }
}
