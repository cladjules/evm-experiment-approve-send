// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/**
 * @title IERC1363Receiver
 * @dev Interface for any contract that wants to support transferAndCall from ERC1363 token contracts
 */
interface IERC1363Receiver {
    /**
     * @notice Handle the receipt of ERC1363 tokens
     * @param operator The address which called `transferAndCall` function
     * @param from The address which are token transferred from
     * @param value The amount of tokens transferred
     * @param data Additional data with no specified format
     * @return `bytes4(keccak256("onTransferReceived(address,address,uint256,bytes)"))` unless throwing
     */
    function onTransferReceived(
        address operator,
        address from,
        uint256 value,
        bytes calldata data
    ) external returns (bytes4);
}

/**
 * @title IERC1363Spender
 * @dev Interface for any contract that wants to support approveAndCall from ERC1363 token contracts
 */
interface IERC1363Spender {
    /**
     * @notice Handle the approval of ERC1363 tokens
     * @param owner The address which called `approveAndCall` function
     * @param value The amount of tokens to be spent
     * @param data Additional data with no specified format
     * @return `bytes4(keccak256("onApprovalReceived(address,uint256,bytes)"))` unless throwing
     */
    function onApprovalReceived(
        address owner,
        uint256 value,
        bytes calldata data
    ) external returns (bytes4);
}
