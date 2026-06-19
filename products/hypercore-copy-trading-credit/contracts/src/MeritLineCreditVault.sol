// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {IERC20} from "./IERC20.sol";
import {CovenantPolicy} from "./CovenantPolicy.sol";
import {IHyperCoreReaderAdapter} from "./HyperCoreReaderAdapter.sol";
import {TraderRegistry} from "./TraderRegistry.sol";

contract MeritLineCreditVault {
    error NotAdmin();
    error TransferFailed();
    error TraderNotApproved();
    error LineInactive();
    error ExceedsCreditLimit();
    error CovenantBreached();
    error InsufficientVaultLiquidity();
    error InsufficientShares();
    error ZeroAmount();
    error InvalidCreditLimit();

    enum Tranche {
        Senior,
        Junior
    }

    struct CreditLine {
        uint256 limit;
        uint256 outstanding;
        uint256 covenantId;
        bytes32 market;
        bool active;
    }

    IERC20 public immutable asset;
    TraderRegistry public immutable registry;
    CovenantPolicy public immutable covenantPolicy;
    IHyperCoreReaderAdapter public reader;
    address public immutable admin;

    uint256 public totalSeniorShares;
    uint256 public totalJuniorShares;
    mapping(address => uint256) public seniorShares;
    mapping(address => uint256) public juniorShares;
    mapping(address => CreditLine) public creditLines;

    event Deposited(address indexed account, Tranche indexed tranche, uint256 amount);
    event Withdrawn(address indexed account, Tranche indexed tranche, uint256 amount);
    event ReaderUpdated(address indexed reader);
    event CreditLineApproved(address indexed trader, uint256 limit, uint256 covenantId, bytes32 market);
    event CreditAllocated(address indexed trader, uint256 amount);
    event CreditRepaid(address indexed trader, uint256 amount);
    event CreditRevoked(address indexed trader, string reason);

    modifier onlyAdmin() {
        if (msg.sender != admin) revert NotAdmin();
        _;
    }

    constructor(
        IERC20 asset_,
        TraderRegistry registry_,
        CovenantPolicy covenantPolicy_,
        IHyperCoreReaderAdapter reader_,
        address admin_
    ) {
        asset = asset_;
        registry = registry_;
        covenantPolicy = covenantPolicy_;
        reader = reader_;
        admin = admin_;
    }

    function deposit(Tranche tranche, uint256 amount) external {
        if (amount == 0) revert ZeroAmount();
        if (!asset.transferFrom(msg.sender, address(this), amount)) revert TransferFailed();
        if (tranche == Tranche.Senior) {
            seniorShares[msg.sender] += amount;
            totalSeniorShares += amount;
        } else {
            juniorShares[msg.sender] += amount;
            totalJuniorShares += amount;
        }
        emit Deposited(msg.sender, tranche, amount);
    }

    function withdraw(Tranche tranche, uint256 amount) external {
        if (amount == 0) revert ZeroAmount();
        if (tranche == Tranche.Senior) {
            if (seniorShares[msg.sender] < amount) revert InsufficientShares();
            seniorShares[msg.sender] -= amount;
            totalSeniorShares -= amount;
        } else {
            if (juniorShares[msg.sender] < amount) revert InsufficientShares();
            juniorShares[msg.sender] -= amount;
            totalJuniorShares -= amount;
        }
        if (asset.balanceOf(address(this)) < amount) revert InsufficientVaultLiquidity();
        if (!asset.transfer(msg.sender, amount)) revert TransferFailed();
        emit Withdrawn(msg.sender, tranche, amount);
    }

    function setReader(IHyperCoreReaderAdapter reader_) external onlyAdmin {
        reader = reader_;
        emit ReaderUpdated(address(reader_));
    }

    function approveCreditLine(address trader, uint256 limit, uint256 covenantId, bytes32 market) external onlyAdmin {
        if (!registry.isEnabled(trader)) revert TraderNotApproved();
        if (limit < creditLines[trader].outstanding) revert InvalidCreditLimit();
        creditLines[trader] = CreditLine({
            limit: limit,
            outstanding: creditLines[trader].outstanding,
            covenantId: covenantId,
            market: market,
            active: true
        });
        emit CreditLineApproved(trader, limit, covenantId, market);
    }

    function allocateCredit(address trader, uint256 amount) external onlyAdmin {
        if (amount == 0) revert ZeroAmount();
        CreditLine storage line = creditLines[trader];
        if (!line.active) revert LineInactive();
        if (line.outstanding + amount > line.limit) revert ExceedsCreditLimit();
        if (asset.balanceOf(address(this)) < amount) revert InsufficientVaultLiquidity();
        bool ok = covenantPolicy.checkSnapshot(line.covenantId, reader.snapshot(trader, line.market));
        if (!ok) revert CovenantBreached();
        line.outstanding += amount;
        if (!asset.transfer(trader, amount)) revert TransferFailed();
        emit CreditAllocated(trader, amount);
    }

    function repayCredit(uint256 amount) external {
        if (amount == 0) revert ZeroAmount();
        CreditLine storage line = creditLines[msg.sender];
        if (line.outstanding < amount) revert ExceedsCreditLimit();
        if (!asset.transferFrom(msg.sender, address(this), amount)) revert TransferFailed();
        line.outstanding -= amount;
        emit CreditRepaid(msg.sender, amount);
    }

    function revokeCredit(address trader, string calldata reason) external onlyAdmin {
        creditLines[trader].active = false;
        emit CreditRevoked(trader, reason);
    }

    function totalDeposits() external view returns (uint256) {
        return totalSeniorShares + totalJuniorShares;
    }
}
