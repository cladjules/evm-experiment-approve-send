// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "../Vault.sol";
import "@openzeppelin/contracts/interfaces/IERC1363Receiver.sol";
import "@openzeppelin/contracts/interfaces/IERC1363Spender.sol";
import "@openzeppelin/contracts/token/ERC20/IERC20.sol";

/**
 * @title StakingVault
 * @notice Vault for ERC1363 pattern with staking functionality
 * @dev Extends shared Vault and adds ERC1363 receiver/spender interfaces for automatic staking
 */
contract StakingVault is Vault, IERC1363Receiver, IERC1363Spender {
    // Staking-specific data (separate from base vault balances)
    mapping(address => mapping(address => uint256)) public stakes; // user => token => amount
    mapping(address => uint256) public totalStaked; // token => total amount

    event Staked(
        address indexed user,
        address indexed token,
        uint256 amount,
        bytes data
    );
    event Unstaked(address indexed user, address indexed token, uint256 amount);

    /**
     * @dev Handle the receipt of ERC1363 tokens (transferAndCall)
     * Automatically stakes the tokens for the sender
     */
    function onTransferReceived(
        address /* operator */,
        address from,
        uint256 amount,
        bytes memory data
    ) external override returns (bytes4) {
        _stake(msg.sender, from, amount, data);
        return this.onTransferReceived.selector;
    }

    /**
     * @dev Handle the approval of ERC1363 tokens (approveAndCall)
     * Pulls and stakes the tokens
     */
    function onApprovalReceived(
        address owner,
        uint256 amount,
        bytes calldata data
    ) external override returns (bytes4) {
        // Transfer tokens from owner to vault
        IERC20(msg.sender).transferFrom(owner, address(this), amount);
        _stake(msg.sender, owner, amount, data);
        return this.onApprovalReceived.selector;
    }

    /**
     * @dev Internal function to stake tokens
     */
    function _stake(
        address token,
        address user,
        uint256 amount,
        bytes memory data
    ) internal {
        require(amount > 0, "Cannot stake 0");

        stakes[user][token] += amount;
        totalStaked[token] += amount;

        emit Staked(user, token, amount, data);
    }

    /**
     * @dev Unstake tokens
     */
    function unstake(address token, uint256 amount) external {
        require(stakes[msg.sender][token] >= amount, "Insufficient stake");

        stakes[msg.sender][token] -= amount;
        totalStaked[token] -= amount;

        // Transfer tokens back to user
        IERC20(token).transfer(msg.sender, amount);

        emit Unstaked(msg.sender, token, amount);
    }

    /**
     * @dev Get user's staked balance
     */
    function getStake(
        address user,
        address token
    ) external view returns (uint256) {
        return stakes[user][token];
    }
}
