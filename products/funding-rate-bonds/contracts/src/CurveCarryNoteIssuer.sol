// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import {MockERC20} from "./MockERC20.sol";

contract CurveCarryNoteIssuer {
    struct Series {
        uint64 maturity;
        uint16 couponBps;
        uint16 reserveBps;
        uint256 cap;
        uint256 totalPrincipalIssued;
        uint256 fixedOutstanding;
        uint256 fundingPool;
        MockERC20 fixedNote;
        MockERC20 floatingNote;
        bool active;
    }

    MockERC20 public immutable asset;
    address public owner;
    uint256 public nextSeriesId;
    mapping(uint256 => Series) public series;

    event SeriesCreated(
        uint256 indexed seriesId,
        uint64 maturity,
        uint16 couponBps,
        uint16 reserveBps,
        uint256 cap,
        address fixedNote,
        address floatingNote
    );
    event NotesIssued(uint256 indexed seriesId, address indexed buyer, uint256 principal);
    event FundingDeposited(uint256 indexed seriesId, address indexed payer, uint256 amount);
    event FixedRedeemed(uint256 indexed seriesId, address indexed holder, uint256 principal, uint256 coupon);
    event FloatingRedeemed(uint256 indexed seriesId, address indexed holder, uint256 amount, uint256 payout);

    error NotOwner();
    error InvalidSeries();
    error InvalidAmount();
    error InvalidAddress();
    error InvalidSeriesTerms();
    error InactiveSeries();
    error SeriesMatured();
    error SeriesNotMatured();
    error CapExceeded();
    error ReserveShortfall(uint256 availableFunding, uint256 requiredFunding);
    error FixedNotesOutstanding();

    constructor(MockERC20 asset_) {
        if (address(asset_) == address(0)) revert InvalidAddress();
        asset = asset_;
        owner = msg.sender;
    }

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    function createSeries(uint64 maturity, uint16 couponBps, uint16 reserveBps, uint256 cap)
        external
        onlyOwner
        returns (uint256 seriesId)
    {
        if (maturity <= block.timestamp || cap == 0) revert InvalidAmount();
        if (couponBps > 10_000 || reserveBps > 10_000 || couponBps + reserveBps > 10_000) {
            revert InvalidSeriesTerms();
        }
        seriesId = nextSeriesId++;
        MockERC20 fixedNote = new MockERC20("CurveCarry Fixed Funding Note", "ccFIX", 6);
        MockERC20 floatingNote = new MockERC20("CurveCarry Floating Funding Note", "ccFLT", 6);

        series[seriesId] = Series({
            maturity: maturity,
            couponBps: couponBps,
            reserveBps: reserveBps,
            cap: cap,
            totalPrincipalIssued: 0,
            fixedOutstanding: 0,
            fundingPool: 0,
            fixedNote: fixedNote,
            floatingNote: floatingNote,
            active: true
        });

        emit SeriesCreated(seriesId, maturity, couponBps, reserveBps, cap, address(fixedNote), address(floatingNote));
    }

    function setSeriesActive(uint256 seriesId, bool active) external onlyOwner {
        Series storage s = _series(seriesId);
        s.active = active;
    }

    function issue(uint256 seriesId, uint256 principal, address fixedReceiver, address floatingReceiver) external {
        Series storage s = _series(seriesId);
        if (!s.active) revert InactiveSeries();
        if (principal == 0) revert InvalidAmount();
        if (fixedReceiver == address(0) || floatingReceiver == address(0)) revert InvalidAddress();
        if (block.timestamp >= s.maturity) revert SeriesMatured();
        if (s.totalPrincipalIssued + principal > s.cap) revert CapExceeded();

        require(asset.transferFrom(msg.sender, address(this), principal), "TRANSFER_FROM");
        s.totalPrincipalIssued += principal;
        s.fixedOutstanding += principal;
        s.fixedNote.mint(fixedReceiver, principal);
        s.floatingNote.mint(floatingReceiver, principal);

        emit NotesIssued(seriesId, msg.sender, principal);
    }

    function depositFunding(uint256 seriesId, uint256 amount) external {
        Series storage s = _series(seriesId);
        if (amount == 0) revert InvalidAmount();
        require(asset.transferFrom(msg.sender, address(this), amount), "TRANSFER_FROM");
        s.fundingPool += amount;
        emit FundingDeposited(seriesId, msg.sender, amount);
    }

    function redeemFixed(uint256 seriesId, uint256 principal) external {
        Series storage s = _series(seriesId);
        if (block.timestamp < s.maturity) revert SeriesNotMatured();
        if (principal == 0) revert InvalidAmount();

        uint256 coupon = fixedCouponDue(s, principal);

        s.fixedNote.burn(msg.sender, principal);
        s.fixedOutstanding -= principal;
        s.fundingPool -= coupon;
        require(asset.transfer(msg.sender, principal + coupon), "TRANSFER");

        emit FixedRedeemed(seriesId, msg.sender, principal, coupon);
    }

    function redeemFloating(uint256 seriesId, uint256 amount) external {
        Series storage s = _series(seriesId);
        if (block.timestamp < s.maturity) revert SeriesNotMatured();
        if (s.fixedOutstanding != 0) revert FixedNotesOutstanding();
        if (amount == 0) revert InvalidAmount();

        uint256 supply = s.floatingNote.totalSupply();
        uint256 payout = supply == 0 ? 0 : (s.fundingPool * amount) / supply;
        s.floatingNote.burn(msg.sender, amount);
        s.fundingPool -= payout;
        require(asset.transfer(msg.sender, payout), "TRANSFER");

        emit FloatingRedeemed(seriesId, msg.sender, amount, payout);
    }

    function fixedCouponDue(Series storage s, uint256 principal) internal view returns (uint256) {
        uint256 coupon = (principal * s.couponBps) / 10_000;
        uint256 reserveFloor = (s.totalPrincipalIssued * s.reserveBps) / 10_000;
        uint256 totalRequired = coupon + reserveFloor;
        if (s.fundingPool < totalRequired) revert ReserveShortfall(s.fundingPool, totalRequired);
        return coupon;
    }

    function previewFixedRedemption(uint256 seriesId, uint256 principal)
        external
        view
        returns (uint256 principalOut, uint256 couponOut, uint256 reserveFloor, uint256 totalFundingRequired)
    {
        Series storage s = _series(seriesId);
        principalOut = principal;
        couponOut = (principal * s.couponBps) / 10_000;
        reserveFloor = (s.totalPrincipalIssued * s.reserveBps) / 10_000;
        totalFundingRequired = couponOut + reserveFloor;
    }

    function seriesTokens(uint256 seriesId) external view returns (address fixedNote, address floatingNote) {
        Series storage s = _series(seriesId);
        return (address(s.fixedNote), address(s.floatingNote));
    }

    function _series(uint256 seriesId) internal view returns (Series storage s) {
        s = series[seriesId];
        if (address(s.fixedNote) == address(0)) revert InvalidSeries();
    }
}
