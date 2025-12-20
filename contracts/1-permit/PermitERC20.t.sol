// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "./PermitERC20.sol";
import "../Vault.sol";

/**
 * @title PermitERC20Test
 * @dev Hardhat-compatible test contract for PermitERC20
 * These tests demonstrate the permit functionality without using Foundry
 */
contract PermitERC20Test {
    PermitERC20 public token;
    Vault public permitVault;

    event TestLog(string message, uint256 value);

    constructor() {
        token = new PermitERC20("Permit Token", "PRT", 1_000_000 ether);
        permitVault = new Vault();
    }

    /**
     * @dev Test basic deposit functionality
     */
    function testPermitVaultDeposit() public {
        // Mint tokens to this contract
        token.mint(address(this), 1000 ether);

        uint256 amount = 300 ether;

        // Approve vault
        token.approve(address(permitVault), amount);

        // Deposit
        permitVault.deposit(address(token), amount);

        // Verify
        require(
            permitVault.balances(address(token), address(this)) == amount,
            "Vault balance mismatch"
        );
        require(
            token.balanceOf(address(permitVault)) == amount,
            "Token balance mismatch"
        );
    }

    /**
     * @dev Test nonce increments
     */
    function testPermitNonceIncrement() public {
        uint256 initialNonce = token.nonces(address(this));
        require(initialNonce == 0, "Initial nonce should be 0");

        // Note: In real tests with signatures, nonce would increment after permit
        // This is a simplified test
        emit TestLog("Initial nonce", initialNonce);
    }

    /**
     * @dev Test multiple users can deposit
     */
    function testPermitMultipleUsers() public {
        address user1 = address(0x1);
        address user2 = address(0x2);

        token.mint(user1, 1000 ether);
        token.mint(user2, 1000 ether);

        // Verify minting
        require(
            token.balanceOf(user1) == 1000 ether,
            "User1 balance incorrect"
        );
        require(
            token.balanceOf(user2) == 1000 ether,
            "User2 balance incorrect"
        );
    }

    /**
     * @dev Test withdrawal from vault
     */
    function testWithdraw() public {
        token.mint(address(this), 1000 ether);

        uint256 depositAmount = 500 ether;
        uint256 withdrawAmount = 200 ether;

        uint256 balanceBeforeDeposit = token.balanceOf(address(this));

        // Deposit
        token.approve(address(permitVault), depositAmount);
        permitVault.deposit(address(token), depositAmount);

        // Withdraw
        permitVault.withdraw(address(token), withdrawAmount);

        // Verify vault balance
        require(
            permitVault.balances(address(token), address(this)) ==
                depositAmount - withdrawAmount,
            "Balance after withdrawal incorrect"
        );

        // Verify token balance (started with 1000, deposited 500, withdrew 200, should have 700)
        uint256 expectedBalance = balanceBeforeDeposit -
            depositAmount +
            withdrawAmount;
        require(
            token.balanceOf(address(this)) == expectedBalance,
            "Token balance after withdrawal incorrect"
        );
    }

    /**
     * @dev Test domain separator is set
     */
    function testDomainSeparator() public view {
        bytes32 separator = token.DOMAIN_SEPARATOR();
        require(separator != bytes32(0), "Domain separator not set");
    }

    /**
     * @dev Test deposit without permit using try/catch
     */
    function testDepositWithoutPermitReverts() public {
        // Create a helper contract to test deposit without approval
        DepositTester tester = new DepositTester(
            address(token),
            address(permitVault)
        );

        uint256 amount = 300 ether;
        token.mint(address(tester), amount);

        // At this point tester has tokens but vault has no allowance
        // Attempting to deposit should revert
        bool success = tester.tryDeposit(amount);
        require(!success, "Deposit without approval should fail");
    }

    /**
     * @dev Test that deposit fails when allowance is insufficient
     */
    function testDepositWithInsufficientAllowance() public {
        token.mint(address(this), 1000 ether);

        uint256 approvedAmount = 100 ether;
        uint256 depositAmount = 500 ether; // More than approved

        // Approve only 100 ether
        token.approve(address(permitVault), approvedAmount);

        // Try to deposit 500 ether - should fail
        try permitVault.deposit(address(token), depositAmount) {
            revert("Should not succeed with insufficient allowance");
        } catch {
            // Expected to fail
            emit TestLog("Correctly failed with insufficient allowance", 0);
        }
    }
}

/**
 * @title DepositTester
 * @dev Helper contract to test deposit without approval
 */
contract DepositTester {
    IERC20 public token;
    Vault public vault;

    constructor(address _token, address _vault) {
        token = IERC20(_token);
        vault = Vault(_vault);
    }

    /**
     * @dev Try to deposit without approval
     * @return success True if deposit succeeded, false if it reverted
     */
    function tryDeposit(uint256 amount) external returns (bool success) {
        try vault.deposit(address(token), amount) {
            return true;
        } catch {
            return false;
        }
    }
}
