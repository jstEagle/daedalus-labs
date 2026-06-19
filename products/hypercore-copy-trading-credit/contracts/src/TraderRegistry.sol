// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

contract TraderRegistry {
    error NotAdmin();
    error TraderDisabled();

    struct Trader {
        bytes32 performanceHash;
        uint64 approvedAt;
        bool enabled;
    }

    address public immutable admin;
    mapping(address => Trader) public traders;

    event TraderApproved(address indexed trader, bytes32 performanceHash);
    event TraderAccessDisabled(address indexed trader);

    modifier onlyAdmin() {
        if (msg.sender != admin) revert NotAdmin();
        _;
    }

    constructor(address admin_) {
        admin = admin_;
    }

    function approveTrader(address trader, bytes32 performanceHash) external onlyAdmin {
        traders[trader] = Trader({
            performanceHash: performanceHash,
            approvedAt: uint64(block.timestamp),
            enabled: true
        });
        emit TraderApproved(trader, performanceHash);
    }

    function disableTrader(address trader) external onlyAdmin {
        if (!traders[trader].enabled) revert TraderDisabled();
        traders[trader].enabled = false;
        emit TraderAccessDisabled(trader);
    }

    function isEnabled(address trader) external view returns (bool) {
        return traders[trader].enabled;
    }
}
