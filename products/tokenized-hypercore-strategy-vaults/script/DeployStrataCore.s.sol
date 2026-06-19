// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {MockERC20} from "../contracts/MockERC20.sol";
import {MockHyperCoreAdapter} from "../contracts/MockHyperCoreAdapter.sol";
import {StrataCoreVault} from "../contracts/StrataCoreVault.sol";
import {IERC20Like} from "../contracts/interfaces/IERC20Like.sol";

interface Vm {
    function startBroadcast(uint256 privateKey) external;
    function stopBroadcast() external;
    function envUint(string calldata key) external view returns (uint256);
    function envOr(string calldata key, address defaultValue) external view returns (address);
}

contract DeployStrataCore {
    Vm internal constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));

    bytes32 public constant HYPE_PERP = keccak256("HYPE-PERP");

    function run() external returns (MockERC20 asset, MockHyperCoreAdapter adapter, StrataCoreVault vault) {
        uint256 deployerKey = vm.envUint("PRIVATE_KEY");
        address manager = vm.envOr("STRATACORE_MANAGER", address(0x1001));
        address guardian = vm.envOr("STRATACORE_GUARDIAN", address(0x1002));
        address feeRecipient = vm.envOr("STRATACORE_FEE_RECIPIENT", address(0x1003));

        vm.startBroadcast(deployerKey);

        asset = new MockERC20("HyperEVM Testnet Mock USDC", "mUSDC", 6);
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

        vm.stopBroadcast();
    }
}
