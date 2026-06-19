// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {IHyperCoreReader} from "./interfaces/IHyperCoreReader.sol";
import {IHyperCoreWriter} from "./interfaces/IHyperCoreWriter.sol";

contract MockHyperCoreAdapter is IHyperCoreReader, IHyperCoreWriter {
    mapping(address => uint256) public equity;
    mapping(address => mapping(bytes32 => PositionSnapshot)) internal positions;

    event ActionWritten(address indexed caller, bytes32 indexed actionId, bytes action);
    event EquitySet(address indexed vault, uint256 equity);
    event PositionSet(address indexed vault, bytes32 indexed market, int256 basePosition, int256 quotePosition);

    function setEquity(address vault, uint256 equity_) external {
        equity[vault] = equity_;
        emit EquitySet(vault, equity_);
    }

    function setPosition(address vault, PositionSnapshot calldata snapshot) external {
        positions[vault][snapshot.market] = snapshot;
        emit PositionSet(vault, snapshot.market, snapshot.basePosition, snapshot.quotePosition);
    }

    function accountEquity(address vault) external view returns (uint256) {
        return equity[vault];
    }

    function position(address vault, bytes32 market) external view returns (PositionSnapshot memory) {
        return positions[vault][market];
    }

    function writeAction(bytes calldata action) external returns (bytes32 actionId) {
        actionId = keccak256(abi.encode(msg.sender, action, block.number));
        emit ActionWritten(msg.sender, actionId, action);
    }
}
