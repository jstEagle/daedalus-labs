// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import "../src/ClaimsController.sol";
import "../src/HyperCoreTriggerAdapter.sol";
import "../src/MockUSDC.sol";
import "../src/PolicyManager.sol";
import "../src/ReportedHyperCoreTriggerAdapter.sol";
import "../src/RiskPool.sol";
import "./ScriptBase.sol";

contract DeployHyperEvmTestnet is Script {
    event Deployed(
        address mockUsdc,
        address riskPool,
        address claimsController,
        address reportedTriggerAdapter,
        address policyManager
    );

    function run() external {
        uint256 privateKey = vm.envUint("PRIVATE_KEY");
        address deployer = vm.addr(privateKey);
        vm.startBroadcast(privateKey);

        MockUSDC usdc = new MockUSDC();
        RiskPool riskPool = new RiskPool(IERC20(address(usdc)));
        ClaimsController claimsController = new ClaimsController();
        ReportedHyperCoreTriggerAdapter triggerAdapter = new ReportedHyperCoreTriggerAdapter(deployer, 10 minutes);
        PolicyManager policyManager = new PolicyManager(
            IERC20(address(usdc)), riskPool, claimsController, IHyperCoreTriggerAdapter(address(triggerAdapter))
        );

        riskPool.setPolicyManager(address(policyManager));
        claimsController.setPolicyManager(address(policyManager));

        vm.stopBroadcast();

        emit Deployed(
            address(usdc), address(riskPool), address(claimsController), address(triggerAdapter), address(policyManager)
        );
    }
}
