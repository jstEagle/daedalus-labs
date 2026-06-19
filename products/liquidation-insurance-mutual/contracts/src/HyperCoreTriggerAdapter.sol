// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

interface IHyperCoreTriggerAdapter {
    function triggerMet(bytes32 market, address account, uint256 liquidationPrice, uint256 expiry)
        external
        view
        returns (bool triggered, uint256 observedPrice, string memory reason);
}

contract MockHyperCoreTriggerAdapter is IHyperCoreTriggerAdapter {
    struct MarketState {
        uint256 markPrice;
        bool stale;
    }

    mapping(bytes32 => MarketState) public marketState;

    event MarketStateSet(bytes32 indexed market, uint256 markPrice, bool stale);

    function setMarketState(bytes32 market, uint256 markPrice, bool stale) external {
        marketState[market] = MarketState({markPrice: markPrice, stale: stale});
        emit MarketStateSet(market, markPrice, stale);
    }

    function triggerMet(bytes32 market, address, uint256 liquidationPrice, uint256 expiry)
        external
        view
        returns (bool triggered, uint256 observedPrice, string memory reason)
    {
        MarketState memory state = marketState[market];
        if (block.timestamp > expiry) {
            return (false, state.markPrice, "POLICY_EXPIRED");
        }
        if (state.stale || state.markPrice == 0) {
            return (false, state.markPrice, "MARKET_STATE_UNAVAILABLE");
        }
        return (state.markPrice <= liquidationPrice, state.markPrice, "MARK_PRICE_CHECK");
    }
}
