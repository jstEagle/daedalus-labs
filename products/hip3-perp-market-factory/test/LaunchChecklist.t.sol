// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {LaunchChecklist} from "../contracts/LaunchChecklist.sol";

contract LaunchChecklistTest {
    function testEmptyChecklistIsNotComplete() external {
        string[] memory labels = new string[](0);
        LaunchChecklist checklist = new LaunchChecklist(address(this), labels);

        require(checklist.checkCount() == 0, "wrong count");
        require(!checklist.allComplete(), "empty checklist should not complete");
    }

    function testChecklistRequiresEveryCheck() external {
        string[] memory labels = new string[](2);
        labels[0] = "Wallet connected";
        labels[1] = "Risk review complete";

        LaunchChecklist checklist = new LaunchChecklist(address(this), labels);
        require(checklist.checkCount() == 2, "wrong count");
        require(!checklist.allComplete(), "should start incomplete");

        checklist.setCheck(0, true);
        require(!checklist.allComplete(), "should require all checks");

        checklist.setCheck(1, true);
        require(checklist.allComplete(), "should complete");
    }

    function testRejectsUnknownCheck() external {
        string[] memory labels = new string[](1);
        labels[0] = "Wallet connected";

        LaunchChecklist checklist = new LaunchChecklist(address(this), labels);
        (bool ok,) = address(checklist).call(abi.encodeWithSelector(checklist.setCheck.selector, 1, true));

        require(!ok, "unknown check should fail");
    }
}
