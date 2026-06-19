// SPDX-License-Identifier: MIT
pragma solidity ^0.8.25;

import {IERC20Like} from "./interfaces/IERC20Like.sol";
import {IHyperCoreReader} from "./interfaces/IHyperCoreReader.sol";
import {IHyperCoreWriter} from "./interfaces/IHyperCoreWriter.sol";

contract StrataCoreVault {
    struct ManagerAction {
        bytes32 market;
        uint256 notional;
        uint256 leverageBps;
        bytes32 actionHash;
        uint64 queuedAt;
    }

    string public name;
    string public symbol;
    uint8 public immutable decimals;
    IERC20Like public immutable asset;
    IHyperCoreReader public hyperCoreReader;
    IHyperCoreWriter public hyperCoreWriter;

    address public owner;
    address public manager;
    address public guardian;
    address public feeRecipient;
    uint256 public totalSupply;
    uint256 public maxLeverageBps;
    uint256 public maxOrderNotional;
    uint256 public managementFeeBps;
    uint256 public lastFeeAccrual;
    bool public paused;
    bool public emergencyClosed;

    mapping(address => uint256) public balanceOf;
    mapping(address => mapping(address => uint256)) public allowance;
    mapping(bytes32 => bool) public allowedMarkets;
    mapping(bytes32 => ManagerAction) public managerActions;

    event Approval(address indexed owner, address indexed spender, uint256 amount);
    event Deposit(address indexed caller, address indexed owner, uint256 assets, uint256 shares);
    event EmergencyClosed(address indexed guardian);
    event FeeAccrued(uint256 shares, uint256 elapsed);
    event ManagerActionSubmitted(bytes32 indexed id, bytes32 indexed coreWriterActionId);
    event ManagerActionQueued(bytes32 indexed id, bytes32 indexed market, uint256 notional, uint256 leverageBps);
    event MarketAllowed(bytes32 indexed market, bool allowed);
    event Paused(address indexed guardian, bool paused);
    event Transfer(address indexed from, address indexed to, uint256 amount);
    event Withdraw(
        address indexed caller, address indexed receiver, address indexed owner, uint256 assets, uint256 shares
    );

    modifier onlyOwner() {
        require(msg.sender == owner, "ONLY_OWNER");
        _;
    }

    modifier onlyManager() {
        require(msg.sender == manager, "ONLY_MANAGER");
        _;
    }

    modifier onlyGuardian() {
        require(msg.sender == guardian || msg.sender == owner, "ONLY_GUARDIAN");
        _;
    }

    modifier activeDeposits() {
        require(!paused, "PAUSED");
        require(!emergencyClosed, "EMERGENCY_CLOSED");
        _;
    }

    constructor(
        IERC20Like asset_,
        IHyperCoreReader hyperCoreReader_,
        IHyperCoreWriter hyperCoreWriter_,
        string memory name_,
        string memory symbol_,
        address manager_,
        address guardian_,
        address feeRecipient_,
        uint256 maxLeverageBps_,
        uint256 maxOrderNotional_,
        uint256 managementFeeBps_
    ) {
        require(address(asset_) != address(0), "ASSET_ZERO");
        require(manager_ != address(0), "MANAGER_ZERO");
        require(guardian_ != address(0), "GUARDIAN_ZERO");
        require(feeRecipient_ != address(0), "FEE_RECIPIENT_ZERO");
        require(maxLeverageBps_ >= 10_000, "LEVERAGE_TOO_LOW");
        require(managementFeeBps_ <= 500, "FEE_TOO_HIGH");

        asset = asset_;
        hyperCoreReader = hyperCoreReader_;
        hyperCoreWriter = hyperCoreWriter_;
        name = name_;
        symbol = symbol_;
        decimals = asset_.decimals();
        owner = msg.sender;
        manager = manager_;
        guardian = guardian_;
        feeRecipient = feeRecipient_;
        maxLeverageBps = maxLeverageBps_;
        maxOrderNotional = maxOrderNotional_;
        managementFeeBps = managementFeeBps_;
        lastFeeAccrual = block.timestamp;
    }

    function totalAssets() public view returns (uint256) {
        return asset.balanceOf(address(this)) + hyperCoreReader.accountEquity(address(this));
    }

    function convertToShares(uint256 assets) public view returns (uint256) {
        uint256 supply = totalSupply;
        uint256 assetsBefore = totalAssets();
        return supply == 0 || assetsBefore == 0 ? assets : (assets * supply) / assetsBefore;
    }

    function convertToAssets(uint256 shares) public view returns (uint256) {
        uint256 supply = totalSupply;
        return supply == 0 ? shares : (shares * totalAssets()) / supply;
    }

    function previewDeposit(uint256 assets) external view returns (uint256) {
        return convertToShares(assets);
    }

    function previewWithdraw(uint256 assets) public view returns (uint256) {
        uint256 supply = totalSupply;
        uint256 assetsNow = totalAssets();
        return supply == 0 || assetsNow == 0 ? assets : _ceilDiv(assets * supply, assetsNow);
    }

    function deposit(uint256 assets, address receiver) external activeDeposits returns (uint256 shares) {
        require(receiver != address(0), "RECEIVER_ZERO");
        require(assets > 0, "ZERO_ASSETS");
        accrueManagementFee();
        shares = convertToShares(assets);
        require(shares > 0, "ZERO_SHARES");
        require(asset.transferFrom(msg.sender, address(this), assets), "ASSET_TRANSFER_FAILED");
        _mint(receiver, shares);
        emit Deposit(msg.sender, receiver, assets, shares);
    }

    function withdraw(uint256 assets, address receiver, address sharesOwner) external returns (uint256 shares) {
        require(receiver != address(0), "RECEIVER_ZERO");
        require(assets > 0, "ZERO_ASSETS");
        accrueManagementFee();
        shares = previewWithdraw(assets);
        if (msg.sender != sharesOwner) {
            uint256 allowed = allowance[sharesOwner][msg.sender];
            require(allowed >= shares, "SHARE_ALLOWANCE");
            if (allowed != type(uint256).max) {
                allowance[sharesOwner][msg.sender] = allowed - shares;
                emit Approval(sharesOwner, msg.sender, allowed - shares);
            }
        }
        _burn(sharesOwner, shares);
        require(asset.transfer(receiver, assets), "ASSET_TRANSFER_FAILED");
        emit Withdraw(msg.sender, receiver, sharesOwner, assets, shares);
    }

    function approve(address spender, uint256 amount) external returns (bool) {
        allowance[msg.sender][spender] = amount;
        emit Approval(msg.sender, spender, amount);
        return true;
    }

    function transfer(address to, uint256 amount) external returns (bool) {
        _transfer(msg.sender, to, amount);
        return true;
    }

    function transferFrom(address from, address to, uint256 amount) external returns (bool) {
        uint256 allowed = allowance[from][msg.sender];
        require(allowed >= amount, "SHARE_ALLOWANCE");
        if (allowed != type(uint256).max) {
            allowance[from][msg.sender] = allowed - amount;
            emit Approval(from, msg.sender, allowed - amount);
        }
        _transfer(from, to, amount);
        return true;
    }

    function accrueManagementFee() public returns (uint256 mintedShares) {
        uint256 elapsed = block.timestamp - lastFeeAccrual;
        if (elapsed == 0 || managementFeeBps == 0 || totalSupply == 0) {
            lastFeeAccrual = block.timestamp;
            return 0;
        }

        mintedShares = (totalSupply * managementFeeBps * elapsed) / (365 days * 10_000);
        lastFeeAccrual = block.timestamp;
        if (mintedShares > 0) {
            _mint(feeRecipient, mintedShares);
            emit FeeAccrued(mintedShares, elapsed);
        }
    }

    function setAllowedMarket(bytes32 market, bool allowed) external onlyOwner {
        allowedMarkets[market] = allowed;
        emit MarketAllowed(market, allowed);
    }

    function setPause(bool paused_) external onlyGuardian {
        paused = paused_;
        emit Paused(msg.sender, paused_);
    }

    function emergencyClose() external onlyGuardian {
        emergencyClosed = true;
        paused = true;
        emit EmergencyClosed(msg.sender);
    }

    function queueManagerAction(bytes32 market, uint256 notional, uint256 leverageBps, bytes32 actionHash)
        external
        onlyManager
        activeDeposits
        returns (bytes32 id)
    {
        require(allowedMarkets[market], "MARKET_NOT_ALLOWED");
        require(notional <= maxOrderNotional, "ORDER_TOO_LARGE");
        require(leverageBps <= maxLeverageBps, "LEVERAGE_TOO_HIGH");
        require(actionHash != bytes32(0), "ACTION_HASH_ZERO");

        id = keccak256(abi.encode(market, notional, leverageBps, actionHash, block.number));
        managerActions[id] = ManagerAction({
            market: market,
            notional: notional,
            leverageBps: leverageBps,
            actionHash: actionHash,
            queuedAt: uint64(block.timestamp)
        });
        emit ManagerActionQueued(id, market, notional, leverageBps);
    }

    function submitQueuedCoreWriterAction(bytes32 queuedActionId, bytes calldata action)
        external
        onlyManager
        activeDeposits
        returns (bytes32 coreWriterActionId)
    {
        require(action.length > 0, "ACTION_EMPTY");
        ManagerAction memory queuedAction = managerActions[queuedActionId];
        require(queuedAction.queuedAt != 0, "ACTION_NOT_QUEUED");
        require(queuedAction.actionHash == keccak256(action), "ACTION_HASH_MISMATCH");

        delete managerActions[queuedActionId];
        coreWriterActionId = hyperCoreWriter.writeAction(action);
        emit ManagerActionSubmitted(queuedActionId, coreWriterActionId);
    }

    function setAdapters(IHyperCoreReader reader, IHyperCoreWriter writer) external onlyOwner {
        hyperCoreReader = reader;
        hyperCoreWriter = writer;
    }

    function _mint(address to, uint256 amount) internal {
        require(to != address(0), "MINT_TO_ZERO");
        totalSupply += amount;
        balanceOf[to] += amount;
        emit Transfer(address(0), to, amount);
    }

    function _burn(address from, uint256 amount) internal {
        require(balanceOf[from] >= amount, "SHARE_BALANCE");
        balanceOf[from] -= amount;
        totalSupply -= amount;
        emit Transfer(from, address(0), amount);
    }

    function _transfer(address from, address to, uint256 amount) internal {
        require(to != address(0), "TRANSFER_TO_ZERO");
        require(balanceOf[from] >= amount, "SHARE_BALANCE");
        balanceOf[from] -= amount;
        balanceOf[to] += amount;
        emit Transfer(from, to, amount);
    }

    function _ceilDiv(uint256 a, uint256 b) internal pure returns (uint256) {
        return a == 0 ? 0 : ((a - 1) / b) + 1;
    }
}
