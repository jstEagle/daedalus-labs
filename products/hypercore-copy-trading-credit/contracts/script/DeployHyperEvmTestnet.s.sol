// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {Script} from "./FoundryScript.sol";
import {CovenantPolicy} from "../src/CovenantPolicy.sol";
import {IERC20} from "../src/IERC20.sol";
import {MeritLineCreditVault} from "../src/MeritLineCreditVault.sol";
import {MockHyperCoreReader} from "../src/MockHyperCoreReader.sol";
import {MockUsdc} from "../src/MockUsdc.sol";
import {TraderRegistry} from "../src/TraderRegistry.sol";

contract DeployHyperEvmTestnet is Script {
    event Deployment(
        address mockUsdc,
        address traderRegistry,
        address covenantPolicy,
        address mockHyperCoreReader,
        address meritLineCreditVault,
        uint256 defaultCovenantId
    );

    function run() external {
        uint256 deployerKey = vm.envUint("PRIVATE_KEY");
        address admin = vm.addr(deployerKey);

        vm.startBroadcast(deployerKey);
        MockUsdc asset = new MockUsdc();
        TraderRegistry registry = new TraderRegistry(admin);
        CovenantPolicy policy = new CovenantPolicy(admin);
        MockHyperCoreReader reader = new MockHyperCoreReader();
        MeritLineCreditVault vault = new MeritLineCreditVault(IERC20(address(asset)), registry, policy, reader, admin);
        uint256 covenantId = policy.createCovenant({
            maxLeverageBps: 30000,
            maxSingleMarketExposure: 250_000e6,
            minLiquidationBufferBps: 1_500,
            maxDailyLoss: 5_000e6,
            maxSnapshotAgeSeconds: 120
        });
        vm.stopBroadcast();

        emit Deployment(address(asset), address(registry), address(policy), address(reader), address(vault), covenantId);
    }
}
