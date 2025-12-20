// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "forge-std/Test.sol";
import "./ERC1363.sol";
import "./StakingVault.sol";

contract ERC1363Test is Test {
    ERC1363Token public token;
    StakingVault public vault;

    address public owner;
    address public user1;
    address public user2;

    event Staked(
        address indexed user,
        address indexed token,
        uint256 amount,
        bytes data
    );
    event Unstaked(address indexed user, address indexed token, uint256 amount);

    function setUp() public {
        owner = address(this);
        user1 = makeAddr("user1");
        user2 = makeAddr("user2");

        token = new ERC1363Token("Stakable Token", "STK", 1_000_000 ether);
        vault = new StakingVault();
    }

    function testStakeUsingTransferAndCall() public {
        // Mint tokens to user1
        token.mint(user1, 1000 ether);

        uint256 stakeAmount = 100 ether;

        // Stake using transferAndCall (one transaction!)
        vm.expectEmit(true, true, false, true);
        emit Staked(user1, address(token), stakeAmount, "");

        vm.prank(user1);
        token.transferAndCall(address(vault), stakeAmount, "");

        // Verify stake
        assertEq(vault.getStake(user1, address(token)), stakeAmount);
        assertEq(vault.totalStaked(address(token)), stakeAmount);
        assertEq(token.balanceOf(address(vault)), stakeAmount);
    }

    function testStakeUsingApproveAndCall() public {
        token.mint(user1, 1000 ether);

        uint256 stakeAmount = 200 ether;

        // Stake using approveAndCall (one transaction!)
        vm.expectEmit(true, true, false, true);
        emit Staked(user1, address(token), stakeAmount, "");

        vm.prank(user1);
        token.approveAndCall(address(vault), stakeAmount, "");

        // Verify stake
        assertEq(vault.getStake(user1, address(token)), stakeAmount);
        assertEq(token.balanceOf(address(vault)), stakeAmount);
    }

    function testStakeWithCustomData() public {
        token.mint(user1, 1000 ether);

        uint256 stakeAmount = 250 ether;
        bytes memory customData = hex"cafebabe";

        vm.expectEmit(true, true, false, true);
        emit Staked(user1, address(token), stakeAmount, customData);

        vm.prank(user1);
        token.transferAndCall(address(vault), stakeAmount, customData);

        assertEq(vault.getStake(user1, address(token)), stakeAmount);
    }

    function testUnstake() public {
        token.mint(user1, 1000 ether);
        uint256 stakeAmount = 300 ether;

        // Stake first
        vm.prank(user1);
        token.transferAndCall(address(vault), stakeAmount, "");

        uint256 balanceBeforeUnstake = token.balanceOf(user1);

        // Unstake
        vm.expectEmit(true, true, false, true);
        emit Unstaked(user1, address(token), stakeAmount);

        vm.prank(user1);
        vault.unstake(address(token), stakeAmount);

        // Verify unstake
        assertEq(vault.getStake(user1, address(token)), 0);
        assertEq(vault.totalStaked(address(token)), 0);
        assertEq(token.balanceOf(user1), balanceBeforeUnstake + stakeAmount);
    }

    function testPartialUnstake() public {
        token.mint(user1, 1000 ether);
        uint256 stakeAmount = 500 ether;
        uint256 unstakeAmount = 200 ether;

        vm.prank(user1);
        token.transferAndCall(address(vault), stakeAmount, "");

        vm.prank(user1);
        vault.unstake(address(token), unstakeAmount);

        assertEq(
            vault.getStake(user1, address(token)),
            stakeAmount - unstakeAmount
        );
    }

    function testMultipleUsersStaking() public {
        address user3 = makeAddr("user3");

        token.mint(user1, 1000 ether);
        token.mint(user3, 1000 ether);

        uint256 stake1 = 100 ether;
        uint256 stake3 = 200 ether;

        vm.prank(user1);
        token.transferAndCall(address(vault), stake1, "");

        vm.prank(user3);
        token.transferAndCall(address(vault), stake3, "");

        assertEq(vault.getStake(user1, address(token)), stake1);
        assertEq(vault.getStake(user3, address(token)), stake3);
        assertEq(vault.totalStaked(address(token)), stake1 + stake3);
    }

    function testCannotUnstakeMoreThanStaked() public {
        token.mint(user1, 1000 ether);

        vm.prank(user1);
        token.transferAndCall(address(vault), 100 ether, "");

        vm.prank(user1);
        vm.expectRevert("Insufficient stake");
        vault.unstake(address(token), 200 ether);
    }

    function testCannotStakeZero() public {
        token.mint(user1, 1000 ether);

        vm.prank(user1);
        vm.expectRevert("Cannot stake 0");
        token.transferAndCall(address(vault), 0, "");
    }
}
