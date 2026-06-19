// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {CoreWriterAdapter} from "../contracts/CoreWriterAdapter.sol";

contract MockCoreWriter {
    bytes public lastAction;

    function sendRawAction(bytes calldata action) external {
        lastAction = action;
    }
}

contract CoreWriterAdapterTest {
    function testWritesAreGated() external {
        MockCoreWriter coreWriter = new MockCoreWriter();
        CoreWriterAdapter adapter = new CoreWriterAdapter(address(this), address(coreWriter));

        (bool blocked,) = address(adapter)
            .call(abi.encodeWithSelector(adapter.sendRawAction.selector, _action(7, abi.encode(uint64(1), true))));
        require(!blocked, "write should be disabled");

        adapter.setWritesEnabled(true);
        bytes memory action = _action(7, abi.encode(uint64(1), true));
        adapter.sendRawAction(action);
        require(keccak256(coreWriter.lastAction()) == keccak256(action), "action mismatch");
    }

    function testRejectsMalformedEnvelope() external {
        MockCoreWriter coreWriter = new MockCoreWriter();
        CoreWriterAdapter adapter = new CoreWriterAdapter(address(this), address(coreWriter));
        adapter.setWritesEnabled(true);

        (bool shortAction,) = address(adapter).call(abi.encodeWithSelector(adapter.sendRawAction.selector, hex"010000"));
        (bool badVersion,) =
            address(adapter).call(abi.encodeWithSelector(adapter.sendRawAction.selector, hex"02000007"));
        (bool unsupportedAction,) =
            address(adapter).call(abi.encodeWithSelector(adapter.sendRawAction.selector, hex"01000010"));

        require(!shortAction, "short action should fail");
        require(!badVersion, "bad version should fail");
        require(!unsupportedAction, "unsupported action should fail");
    }

    function _action(uint24 actionId, bytes memory encoded) private pure returns (bytes memory action) {
        action = new bytes(4 + encoded.length);
        bytes3 actionIdBytes = bytes3(actionId);
        action[0] = 0x01;
        action[1] = actionIdBytes[0];
        action[2] = actionIdBytes[1];
        action[3] = actionIdBytes[2];
        for (uint256 i = 0; i < encoded.length; i++) {
            action[4 + i] = encoded[i];
        }
    }
}
