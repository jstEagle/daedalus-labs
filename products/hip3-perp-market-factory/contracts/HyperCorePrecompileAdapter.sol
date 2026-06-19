// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {IHyperCoreRead} from "./interfaces/IHyperCoreRead.sol";

contract HyperCorePrecompileAdapter is IHyperCoreRead {
    address public immutable perpOraclePricePrecompile;
    address public immutable l1BlockNumberPrecompile;

    error PrecompileCallFailed(address precompile);
    error InvalidOutput(address precompile, uint256 length);

    constructor(address perpOraclePricePrecompile_, address l1BlockNumberPrecompile_) {
        perpOraclePricePrecompile = perpOraclePricePrecompile_;
        l1BlockNumberPrecompile = l1BlockNumberPrecompile_;
    }

    function readPerpOraclePrice(uint32 asset) external view returns (uint256 price) {
        bytes memory output = _staticRead(perpOraclePricePrecompile, abi.encode(asset));
        return abi.decode(output, (uint256));
    }

    function readL1BlockNumber() external view returns (uint256 blockNumber) {
        bytes memory output = _staticRead(l1BlockNumberPrecompile, "");
        return abi.decode(output, (uint256));
    }

    function _staticRead(address target, bytes memory input) private view returns (bytes memory) {
        (bool ok, bytes memory output) = target.staticcall(input);
        if (!ok) revert PrecompileCallFailed(target);
        if (output.length != 32) revert InvalidOutput(target, output.length);
        return output;
    }
}
