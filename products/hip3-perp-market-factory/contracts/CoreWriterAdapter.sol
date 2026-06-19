// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {Ownable} from "./Ownable.sol";
import {ICoreWriter} from "./interfaces/ICoreWriter.sol";

contract CoreWriterAdapter is Ownable {
    address public immutable coreWriter;
    bool public writesEnabled;

    event WritesEnabledSet(bool enabled);
    event ActionSent(bytes action);

    error WritesDisabled();
    error EmptyAction();
    error InvalidActionEnvelope();
    error UnsupportedActionId(uint24 actionId);

    constructor(address initialOwner, address coreWriter_) Ownable(initialOwner) {
        if (coreWriter_ == address(0)) revert ZeroAddress();
        coreWriter = coreWriter_;
    }

    function setWritesEnabled(bool enabled) external onlyOwner {
        writesEnabled = enabled;
        emit WritesEnabledSet(enabled);
    }

    function sendRawAction(bytes calldata action) external onlyOwner {
        if (!writesEnabled) revert WritesDisabled();
        if (action.length == 0) revert EmptyAction();
        _validateActionEnvelope(action);
        ICoreWriter(coreWriter).sendRawAction(action);
        emit ActionSent(action);
    }

    function _validateActionEnvelope(bytes calldata action) private pure {
        if (action.length < 4 || action[0] != 0x01) revert InvalidActionEnvelope();

        uint24 actionId = (uint24(uint8(action[1])) << 16) | (uint24(uint8(action[2])) << 8) | uint24(uint8(action[3]));
        if (actionId == 0 || actionId > 15) revert UnsupportedActionId(actionId);
    }
}
