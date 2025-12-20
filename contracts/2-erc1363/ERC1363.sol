// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
import "./interfaces/IERC1363.sol";

/**
 * @title ERC1363
 * @dev Implementation of the ERC1363 standard with transferAndCall and approveAndCall
 * This allows tokens to notify receiving contracts about transfers/approvals
 */
contract ERC1363 is ERC20 {
    // ERC1363 interface IDs
    bytes4 private constant INTERFACE_ID_ERC1363_TRANSFER = 0x4bbee2df;
    bytes4 private constant INTERFACE_ID_ERC1363_APPROVE = 0xfb9ec8ce;

    constructor(
        string memory name,
        string memory symbol,
        uint256 initialSupply
    ) ERC20(name, symbol) {
        _mint(msg.sender, initialSupply);
    }

    /**
     * @dev Transfer tokens and then call `onTransferReceived` on receiver
     * @param to The address to transfer to
     * @param amount The amount to be transferred
     * @param data Additional data with no specified format
     * @return true unless throwing
     */
    function transferAndCall(
        address to,
        uint256 amount,
        bytes memory data
    ) public returns (bool) {
        transfer(to, amount);
        require(
            _checkOnTransferReceived(msg.sender, to, amount, data),
            "ERC1363: transfer to non ERC1363Receiver implementer"
        );
        return true;
    }

    /**
     * @dev Approve and then call `onApprovalReceived` on spender
     * @param spender The address which will spend the funds
     * @param amount The amount of tokens to be spent
     * @param data Additional data with no specified format
     * @return true unless throwing
     */
    function approveAndCall(
        address spender,
        uint256 amount,
        bytes memory data
    ) public returns (bool) {
        approve(spender, amount);
        require(
            _checkOnApprovalReceived(spender, amount, data),
            "ERC1363: approve to non ERC1363Spender implementer"
        );
        return true;
    }

    /**
     * @dev Internal function to invoke `onTransferReceived` on a target address
     */
    function _checkOnTransferReceived(
        address from,
        address to,
        uint256 amount,
        bytes memory data
    ) private returns (bool) {
        if (to.code.length == 0) {
            revert("ERC1363: transfer to non contract address");
        }

        try
            IERC1363Receiver(to).onTransferReceived(
                msg.sender,
                from,
                amount,
                data
            )
        returns (bytes4 retval) {
            return retval == IERC1363Receiver.onTransferReceived.selector;
        } catch (bytes memory reason) {
            if (reason.length == 0) {
                revert("ERC1363: transfer to non ERC1363Receiver implementer");
            } else {
                assembly {
                    revert(add(32, reason), mload(reason))
                }
            }
        }
    }

    /**
     * @dev Internal function to invoke `onApprovalReceived` on a target address
     */
    function _checkOnApprovalReceived(
        address spender,
        uint256 amount,
        bytes memory data
    ) private returns (bool) {
        if (spender.code.length == 0) {
            revert("ERC1363: approve to non contract address");
        }

        try
            IERC1363Spender(spender).onApprovalReceived(
                msg.sender,
                amount,
                data
            )
        returns (bytes4 retval) {
            return retval == IERC1363Spender.onApprovalReceived.selector;
        } catch (bytes memory reason) {
            if (reason.length == 0) {
                revert("ERC1363: approve to non ERC1363Spender implementer");
            } else {
                assembly {
                    revert(add(32, reason), mload(reason))
                }
            }
        }
    }

    /**
     * @dev Mint tokens (for testing purposes)
     */
    function mint(address to, uint256 amount) external {
        _mint(to, amount);
    }
}
