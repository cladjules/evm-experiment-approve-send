import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { network } from "hardhat";
import { parseEther, encodeFunctionData } from "viem";

/**
 * EIP-7702 BatchExecutor Tests
 *
 * IMPORTANT: EIP-7702 is not yet fully supported in testing environments.
 * These tests demonstrate the CONCEPT of what EIP-7702 enables.
 *
 * In production with real EIP-7702:
 * - EOA signs authorization: { chainId, address: batchExecutor, nonce }
 * - Transaction includes authorizationList field
 * - EOA's code temporarily points to BatchExecutor bytecode
 * - EOA calls executeBatch() on ITSELF
 * - Inside batched calls, msg.sender = EOA (not BatchExecutor contract)
 * - Gas paid from EOA's existing ETH balance
 *
 * These tests show the approve + deposit pattern that EIP-7702 would enable atomically.
 */
describe("EIP-7702 BatchExecutor Concept", async function () {
  const { viem } = await network.connect();
  const publicClient = await viem.getPublicClient();

  const setUp = async function () {
    const [deployer, eoa] = await viem.getWalletClients();

    // Deploy contracts
    const batchExecutor = await viem.deployContract("BatchExecutor");
    const vault = await viem.deployContract("Vault");
    const token = await viem.deployContract(
      "contracts/3-eip7702/mocks/MockERC20.sol:MockERC20",
      ["Test Token", "TEST", 18]
    );

    // Fund EOA with tokens
    const mintTx = await token.write.mint(
      [eoa.account.address, parseEther("10000")],
      { account: deployer.account }
    );
    await publicClient.waitForTransactionReceipt({ hash: mintTx });

    return { batchExecutor, vault, token, deployer, eoa };
  };

  it("should demonstrate approve and deposit pattern", async function () {
    const { vault, token, eoa } = await setUp();
    const depositAmount = parseEther("1000");

    // In EIP-7702, these would be atomic in one executeBatch call
    // For now, we demonstrate the pattern sequentially

    // Step 1: Approve
    const approveTx = await token.write.approve(
      [vault.address, depositAmount],
      { account: eoa.account }
    );
    await publicClient.waitForTransactionReceipt({ hash: approveTx });

    // Step 2: Deposit
    const depositTx = await vault.write.deposit(
      [token.address, depositAmount],
      { account: eoa.account }
    );
    await publicClient.waitForTransactionReceipt({ hash: depositTx });

    // Verify deposit
    const vaultBalance = await vault.read.getBalance([
      token.address,
      eoa.account.address,
    ]);
    assert.equal(vaultBalance, depositAmount);
  });

  it("should handle multiple deposits", async function () {
    const { vault, token, eoa } = await setUp();
    const depositAmount = parseEther("500");
    const numDeposits = 3;

    for (let i = 0; i < numDeposits; i++) {
      const approveTx = await token.write.approve(
        [vault.address, depositAmount],
        { account: eoa.account }
      );
      await publicClient.waitForTransactionReceipt({ hash: approveTx });

      const depositTx = await vault.write.deposit(
        [token.address, depositAmount],
        { account: eoa.account }
      );
      await publicClient.waitForTransactionReceipt({ hash: depositTx });
    }

    const vaultBalance = await vault.read.getBalance([
      token.address,
      eoa.account.address,
    ]);
    assert.equal(vaultBalance, depositAmount * BigInt(numDeposits));
  });

  it("should allow deposit then withdraw", async function () {
    const { vault, token, eoa } = await setUp();
    const depositAmount = parseEther("1000");

    // Deposit
    const approveTx = await token.write.approve(
      [vault.address, depositAmount],
      { account: eoa.account }
    );
    await publicClient.waitForTransactionReceipt({ hash: approveTx });

    const depositTx = await vault.write.deposit(
      [token.address, depositAmount],
      { account: eoa.account }
    );
    await publicClient.waitForTransactionReceipt({ hash: depositTx });

    // Verify deposit
    const vaultBalance = await vault.read.getBalance([
      token.address,
      eoa.account.address,
    ]);
    assert.equal(vaultBalance, depositAmount);

    // Withdraw
    const balanceBefore = await token.read.balanceOf([eoa.account.address]);
    const withdrawTx = await vault.write.withdraw(
      [token.address, depositAmount],
      { account: eoa.account }
    );
    await publicClient.waitForTransactionReceipt({ hash: withdrawTx });

    const balanceAfter = await token.read.balanceOf([eoa.account.address]);
    assert.equal(balanceAfter, balanceBefore + depositAmount);
  });
});
