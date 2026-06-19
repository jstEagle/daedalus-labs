// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {ForgePerpsFactory} from "../contracts/ForgePerpsFactory.sol";

contract ForgePerpsFactoryTest {
    function testCreateLaunchAndMarket() external {
        ForgePerpsFactory factory = new ForgePerpsFactory(address(this));

        uint256 launchId = factory.createLaunch("FRGE", "ForgePerps Crypto Factors", 0, address(0xBEEF));
        factory.addMarket(
            launchId,
            ForgePerpsFactory.MarketConfig({
                coin: "AIIDX", szDecimals: 2, marginTableId: 1, notionalOiCap: 1_000_000, oracleId: keccak256("AIIDX")
            })
        );
        factory.setStatus(launchId, ForgePerpsFactory.LaunchStatus.Review);

        (
            string memory dex,
            string memory fullName,
            uint64 collateralToken,
            address feeRecipient,
            ForgePerpsFactory.LaunchStatus status,
            uint256 marketCount
        ) = factory.launches(launchId);

        assertEq(dex, "FRGE");
        assertEq(fullName, "ForgePerps Crypto Factors");
        assertEq(collateralToken, 0);
        assertEq(feeRecipient, address(0xBEEF));
        assertEq(uint256(status), uint256(ForgePerpsFactory.LaunchStatus.Review));
        assertEq(marketCount, 1);
    }

    function testRejectBackwardStatusTransition() external {
        ForgePerpsFactory factory = new ForgePerpsFactory(address(this));
        uint256 launchId = factory.createLaunch("FRGE", "ForgePerps Crypto Factors", 0, address(0xBEEF));
        factory.addMarket(
            launchId,
            ForgePerpsFactory.MarketConfig({
                coin: "AIIDX", szDecimals: 2, marginTableId: 1, notionalOiCap: 1_000_000, oracleId: keccak256("AIIDX")
            })
        );
        factory.setStatus(launchId, ForgePerpsFactory.LaunchStatus.Review);
        factory.setStatus(launchId, ForgePerpsFactory.LaunchStatus.Approved);

        (bool ok,) = address(factory)
            .call(abi.encodeWithSelector(factory.setStatus.selector, launchId, ForgePerpsFactory.LaunchStatus.Review));

        assertTrue(!ok);
    }

    function testRejectInvalidLaunchInputs() external {
        ForgePerpsFactory factory = new ForgePerpsFactory(address(this));

        (bool emptyDex,) = address(factory)
            .call(abi.encodeWithSelector(factory.createLaunch.selector, "", "No Dex", 0, address(0xBEEF)));
        (bool shortDex,) = address(factory)
            .call(abi.encodeWithSelector(factory.createLaunch.selector, "F", "Short Dex", 0, address(0xBEEF)));
        (bool emptyFullName,) =
            address(factory).call(abi.encodeWithSelector(factory.createLaunch.selector, "FRGE", "", 0, address(0xBEEF)));
        (bool emptyFeeRecipient,) = address(factory)
            .call(abi.encodeWithSelector(factory.createLaunch.selector, "FRGE", "No Fee", 0, address(0)));

        assertTrue(!emptyDex);
        assertTrue(!shortDex);
        assertTrue(!emptyFullName);
        assertTrue(!emptyFeeRecipient);
    }

    function testRejectSkippingStatusTransitions() external {
        ForgePerpsFactory factory = new ForgePerpsFactory(address(this));
        uint256 launchId = factory.createLaunch("FRGE", "ForgePerps Crypto Factors", 0, address(0xBEEF));

        (bool ok,) = address(factory)
            .call(abi.encodeWithSelector(factory.setStatus.selector, launchId, ForgePerpsFactory.LaunchStatus.Deployed));

        assertTrue(!ok);
    }

    function testRejectInvalidMarketConfig() external {
        ForgePerpsFactory factory = new ForgePerpsFactory(address(this));
        uint256 launchId = factory.createLaunch("FRGE", "ForgePerps Crypto Factors", 0, address(0xBEEF));

        (bool zeroMarginTable,) = address(factory)
            .call(
                abi.encodeWithSelector(
                    factory.addMarket.selector,
                    launchId,
                    ForgePerpsFactory.MarketConfig({
                    coin: "AIIDX",
                    szDecimals: 2,
                    marginTableId: 0,
                    notionalOiCap: 1_000_000,
                    oracleId: keccak256("AIIDX")
                })
                )
            );
        (bool lowOiCap,) = address(factory)
            .call(
                abi.encodeWithSelector(
                    factory.addMarket.selector,
                    launchId,
                    ForgePerpsFactory.MarketConfig({
                    coin: "AIIDX", szDecimals: 2, marginTableId: 1, notionalOiCap: 999_999, oracleId: keccak256("AIIDX")
                })
                )
            );
        (bool emptyOracle,) = address(factory)
            .call(
                abi.encodeWithSelector(
                    factory.addMarket.selector,
                    launchId,
                    ForgePerpsFactory.MarketConfig({
                    coin: "AIIDX", szDecimals: 2, marginTableId: 1, notionalOiCap: 1_000_000, oracleId: bytes32(0)
                })
                )
            );

        assertTrue(!zeroMarginTable);
        assertTrue(!lowOiCap);
        assertTrue(!emptyOracle);
    }

    function testRejectAddingMarketAfterApproval() external {
        ForgePerpsFactory factory = new ForgePerpsFactory(address(this));
        uint256 launchId = factory.createLaunch("FRGE", "ForgePerps Crypto Factors", 0, address(0xBEEF));
        factory.addMarket(
            launchId,
            ForgePerpsFactory.MarketConfig({
                coin: "AIIDX", szDecimals: 2, marginTableId: 1, notionalOiCap: 1_000_000, oracleId: keccak256("AIIDX")
            })
        );
        factory.setStatus(launchId, ForgePerpsFactory.LaunchStatus.Review);
        factory.setStatus(launchId, ForgePerpsFactory.LaunchStatus.Approved);

        (bool ok,) = address(factory)
            .call(
                abi.encodeWithSelector(
                    factory.addMarket.selector,
                    launchId,
                    ForgePerpsFactory.MarketConfig({
                    coin: "AIIDX",
                    szDecimals: 2,
                    marginTableId: 1,
                    notionalOiCap: 1_000_000,
                    oracleId: keccak256("AIIDX")
                })
                )
            );

        assertTrue(!ok);
    }

    function assertEq(string memory actual, string memory expected) internal pure {
        require(keccak256(bytes(actual)) == keccak256(bytes(expected)), "string mismatch");
    }

    function assertEq(uint256 actual, uint256 expected) internal pure {
        require(actual == expected, "uint mismatch");
    }

    function assertEq(address actual, address expected) internal pure {
        require(actual == expected, "address mismatch");
    }

    function assertTrue(bool value) internal pure {
        require(value, "assert true failed");
    }
}
