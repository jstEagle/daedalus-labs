// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {FeeRouter} from "../contracts/FeeRouter.sol";

contract FeeSink {
    receive() external payable {}
}

contract ReenteringFeeSink {
    FeeRouter public router;

    function setRouter(FeeRouter router_) external {
        router = router_;
    }

    receive() external payable {
        if (address(router).balance > 0) {
            router.distribute();
        }
    }
}

contract FeeRouterTest {
    function testDistributesFeesByBps() external {
        FeeSink a = new FeeSink();
        FeeSink b = new FeeSink();
        FeeRouter.Split[] memory splits = new FeeRouter.Split[](2);
        splits[0] = FeeRouter.Split({recipient: address(a), bps: 7_000});
        splits[1] = FeeRouter.Split({recipient: address(b), bps: 3_000});

        FeeRouter router = new FeeRouter(address(this), splits);
        (bool sent,) = address(router).call{value: 1 ether}("");
        require(sent, "fee send failed");

        router.distribute();

        require(address(a).balance == 0.7 ether, "recipient a mismatch");
        require(address(b).balance == 0.3 ether, "recipient b mismatch");
    }

    function testRejectsInvalidSplits() external {
        FeeRouter.Split[] memory badTotal = new FeeRouter.Split[](2);
        badTotal[0] = FeeRouter.Split({recipient: address(0xA), bps: 6_000});
        badTotal[1] = FeeRouter.Split({recipient: address(0xB), bps: 3_000});

        (bool badBps,) = address(this).call(abi.encodeWithSelector(this.deployRouter.selector, badTotal));
        require(!badBps, "bad bps should fail");

        FeeRouter.Split[] memory badRecipient = new FeeRouter.Split[](1);
        badRecipient[0] = FeeRouter.Split({recipient: address(0), bps: 10_000});

        (bool zeroRecipient,) = address(this).call(abi.encodeWithSelector(this.deployRouter.selector, badRecipient));
        require(!zeroRecipient, "zero recipient should fail");
    }

    function testRejectsReentrantDistribution() external {
        ReenteringFeeSink attacker = new ReenteringFeeSink();
        FeeSink b = new FeeSink();
        FeeRouter.Split[] memory splits = new FeeRouter.Split[](2);
        splits[0] = FeeRouter.Split({recipient: address(attacker), bps: 5_000});
        splits[1] = FeeRouter.Split({recipient: address(b), bps: 5_000});

        FeeRouter router = new FeeRouter(address(this), splits);
        attacker.setRouter(router);
        (bool sent,) = address(router).call{value: 1 ether}("");
        require(sent, "fee send failed");

        (bool ok,) = address(router).call(abi.encodeWithSelector(router.distribute.selector));

        require(!ok, "reentrant distribution should fail");
        require(address(router).balance == 1 ether, "revert should preserve balance");
    }

    function deployRouter(FeeRouter.Split[] calldata splits) external returns (FeeRouter) {
        return new FeeRouter(address(this), splits);
    }
}
