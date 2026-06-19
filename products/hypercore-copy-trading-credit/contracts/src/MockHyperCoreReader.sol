// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {HyperCoreSnapshot, IHyperCoreReaderAdapter} from "./HyperCoreReaderAdapter.sol";

contract MockHyperCoreReader is IHyperCoreReaderAdapter {
    mapping(address => mapping(bytes32 => HyperCoreSnapshot)) internal snapshots;

    function setSnapshot(address trader, bytes32 market, HyperCoreSnapshot calldata snap) external {
        snapshots[trader][market] = snap;
    }

    function snapshot(address trader, bytes32 market) external view returns (HyperCoreSnapshot memory) {
        return snapshots[trader][market];
    }
}
