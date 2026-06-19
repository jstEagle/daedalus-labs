// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {BasisVault} from "../src/BasisVault.sol";
import {CurveCarryNoteIssuer} from "../src/CurveCarryNoteIssuer.sol";
import {MockERC20} from "../src/MockERC20.sol";
import {MockHyperCoreFundingAdapter} from "../src/HyperCoreFundingAdapter.sol";

interface Vm {
    function envUint(string calldata name) external view returns (uint256);
    function startBroadcast(uint256 privateKey) external;
    function stopBroadcast() external;
}

contract DeployHyperEVMTestnet {
    Vm internal constant vm = Vm(address(uint160(uint256(keccak256("hevm cheat code")))));
    bytes32 internal constant ETH_PERP = keccak256("ETH-PERP");

    function run()
        external
        returns (
            MockERC20 collateral,
            MockHyperCoreFundingAdapter adapter,
            BasisVault vault,
            CurveCarryNoteIssuer issuer
        )
    {
        uint256 deployerKey = vm.envUint("PRIVATE_KEY");

        vm.startBroadcast(deployerKey);
        collateral = new MockERC20("Mock USDC", "mUSDC", 6);
        adapter = new MockHyperCoreFundingAdapter();
        vault = new BasisVault(collateral, adapter, ETH_PERP);
        issuer = new CurveCarryNoteIssuer(collateral);
        issuer.createSeries(uint64(block.timestamp + 30 days), 650, 250, 100_000e6);
        vm.stopBroadcast();
    }
}
