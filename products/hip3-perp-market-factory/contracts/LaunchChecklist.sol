// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Ownable} from "./Ownable.sol";

contract LaunchChecklist is Ownable {
    struct Check {
        string label;
        bool complete;
    }

    Check[] public checks;

    event CheckAdded(uint256 indexed id, string label);
    event CheckSet(uint256 indexed id, bool complete);

    error EmptyLabel();
    error UnknownCheck();

    constructor(address initialOwner, string[] memory labels) Ownable(initialOwner) {
        for (uint256 i = 0; i < labels.length; i++) {
            _addCheck(labels[i]);
        }
    }

    function checkCount() external view returns (uint256) {
        return checks.length;
    }

    function addCheck(string calldata label) external onlyOwner {
        _addCheck(label);
    }

    function setCheck(uint256 id, bool complete) external onlyOwner {
        if (id >= checks.length) revert UnknownCheck();
        checks[id].complete = complete;
        emit CheckSet(id, complete);
    }

    function allComplete() public view returns (bool) {
        if (checks.length == 0) return false;
        for (uint256 i = 0; i < checks.length; i++) {
            if (!checks[i].complete) return false;
        }
        return true;
    }

    function _addCheck(string memory label) private {
        if (bytes(label).length == 0) revert EmptyLabel();
        checks.push(Check({label: label, complete: false}));
        emit CheckAdded(checks.length - 1, label);
    }
}
