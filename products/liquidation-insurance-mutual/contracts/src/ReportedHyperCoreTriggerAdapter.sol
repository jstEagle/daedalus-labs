// SPDX-License-Identifier: MIT
pragma solidity ^0.8.26;

import "./HyperCoreTriggerAdapter.sol";

contract ReportedHyperCoreTriggerAdapter is IHyperCoreTriggerAdapter {
    struct Observation {
        uint256 markPrice;
        uint256 observedAt;
    }

    address public owner;
    address public reporter;
    uint256 public maxObservationAge;

    mapping(bytes32 => mapping(address => Observation)) public observations;

    event ReporterSet(address indexed reporter);
    event MaxObservationAgeSet(uint256 maxObservationAge);
    event ObservationReported(bytes32 indexed market, address indexed account, uint256 markPrice, uint256 observedAt);

    error NotOwner();
    error NotReporter();
    error InvalidObservation();

    constructor(address reporter_, uint256 maxObservationAge_) {
        owner = msg.sender;
        reporter = reporter_;
        maxObservationAge = maxObservationAge_;
    }

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    modifier onlyReporter() {
        if (msg.sender != reporter) revert NotReporter();
        _;
    }

    function setReporter(address reporter_) external onlyOwner {
        reporter = reporter_;
        emit ReporterSet(reporter_);
    }

    function setMaxObservationAge(uint256 maxObservationAge_) external onlyOwner {
        maxObservationAge = maxObservationAge_;
        emit MaxObservationAgeSet(maxObservationAge_);
    }

    function reportObservation(bytes32 market, address account, uint256 markPrice, uint256 observedAt)
        external
        onlyReporter
    {
        if (market == bytes32(0) || account == address(0) || markPrice == 0 || observedAt > block.timestamp) {
            revert InvalidObservation();
        }
        observations[market][account] = Observation({markPrice: markPrice, observedAt: observedAt});
        emit ObservationReported(market, account, markPrice, observedAt);
    }

    function triggerMet(bytes32 market, address account, uint256 liquidationPrice, uint256 expiry)
        external
        view
        returns (bool triggered, uint256 observedPrice, string memory reason)
    {
        Observation memory observation = observations[market][account];
        if (block.timestamp > expiry) {
            return (false, observation.markPrice, "POLICY_EXPIRED");
        }
        if (observation.markPrice == 0) {
            return (false, 0, "MARKET_STATE_UNAVAILABLE");
        }
        if (observation.observedAt > expiry) {
            return (false, observation.markPrice, "OBSERVED_AFTER_EXPIRY");
        }
        if (block.timestamp - observation.observedAt > maxObservationAge) {
            return (false, observation.markPrice, "MARKET_STATE_STALE");
        }
        return (observation.markPrice <= liquidationPrice, observation.markPrice, "REPORTED_HYPERCORE_MARK");
    }
}
