// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "@openzeppelin/contracts/token/ERC20/extensions/ERC1363.sol";

/**
 * @title ERC1363Token
 * @dev Implementation of the ERC1363 standard using OpenZeppelin's implementation
 * This allows tokens to notify receiving contracts about transfers/approvals
 *
 * Uses OpenZeppelin v5.4.0+ which includes full ERC1363 support:
 * - transferAndCall: Transfer tokens and call receiver
 * - transferFromAndCall: TransferFrom and call receiver
 * - approveAndCall: Approve and call spender
 */
contract ERC1363Token is ERC1363 {
    constructor(
        string memory name,
        string memory symbol,
        uint256 initialSupply
    ) ERC20(name, symbol) {
        _mint(msg.sender, initialSupply);
    }

    /**
     * @dev Mint tokens (for testing purposes)
     */
    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}
