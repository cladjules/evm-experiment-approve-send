// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "@openzeppelin/contracts/token/ERC20/IERC20.sol";

/**
 * @title Vault
 * @notice Generic vault contract for testing approve + deposit patterns
 * @dev Can be extended by test contracts to add specific functionality
 */
contract Vault {
    mapping(address => mapping(address => uint256)) public balances;

    event Deposit(address indexed token, address indexed user, uint256 amount);
    event Withdraw(address indexed token, address indexed user, uint256 amount);

    /**
     * @notice Deposit tokens into the vault
     * @dev Calls transferFrom() to pull tokens from msg.sender
     * @param token The ERC20 token to deposit
     * @param amount The amount to deposit
     */
    function deposit(address token, uint256 amount) external virtual {
        require(
            IERC20(token).transferFrom(msg.sender, address(this), amount),
            "Transfer failed"
        );
        balances[token][msg.sender] += amount;
        emit Deposit(token, msg.sender, amount);
    }

    /**
     * @notice Withdraw tokens from the vault
     * @param token The ERC20 token to withdraw
     * @param amount The amount to withdraw
     */
    function withdraw(address token, uint256 amount) external virtual {
        require(balances[token][msg.sender] >= amount, "Insufficient balance");
        balances[token][msg.sender] -= amount;
        require(IERC20(token).transfer(msg.sender, amount), "Transfer failed");
        emit Withdraw(token, msg.sender, amount);
    }

    /**
     * @notice Get the balance of a user for a specific token
     * @param token The ERC20 token
     * @param user The user address
     * @return The balance
     */
    function getBalance(
        address token,
        address user
    ) external view returns (uint256) {
        return balances[token][user];
    }
}
