// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

/**
 * @title BatchExecutor
 * @notice EIP-7702 delegation target for EOAs to execute batched operations
 * @dev EOAs can temporarily set their code to this contract via EIP-7702
 *      enabling them to batch approve + transfer in a single transaction
 *
 * Key Concept:
 * - EOA signs EIP-7702 authorization pointing to this contract
 * - EOA's code is temporarily set to this contract's bytecode
 * - EOA can now call executeBatch() on itself
 * - After transaction, EOA reverts to normal (or keeps delegation)
 *
 * Benefits:
 * - ✅ Works with any existing ERC-20 token (no token modifications needed)
 * - ✅ Keep your existing EOA address (no migration)
 * - ✅ Simple and efficient - native protocol feature
 * - ✅ Gas paid from EOA's existing ETH balance
 * - ✅ Forward-compatible with future account abstraction
 */
contract BatchExecutor {
    /**
     * @notice Execute multiple calls in a single transaction
     * @dev This is called by the EOA on itself after EIP-7702 delegation
     * @param targets Array of contract addresses to call
     * @param values Array of ETH values to send with each call
     * @param calldatas Array of encoded function calls
     * @return results Array of return data from each call
     *
     * Example usage:
     * EOA authorizes this contract via EIP-7702, then calls:
     * executeBatch(
     *   [tokenAddress, vaultAddress],
     *   [0, 0],
     *   [
     *     abi.encodeWithSignature("approve(address,uint256)", vault, amount),
     *     abi.encodeWithSignature("deposit(address,uint256)", token, amount)
     *   ]
     * )
     */
    function executeBatch(
        address[] calldata targets,
        uint256[] calldata values,
        bytes[] calldata calldatas
    ) external payable returns (bytes[] memory results) {
        require(
            targets.length == values.length &&
                values.length == calldatas.length,
            "BatchExecutor: length mismatch"
        );

        results = new bytes[](targets.length);

        for (uint256 i = 0; i < targets.length; i++) {
            (bool success, bytes memory result) = targets[i].call{
                value: values[i]
            }(calldatas[i]);

            require(success, "BatchExecutor: call failed");

            results[i] = result;
        }

        return results;
    }
}
