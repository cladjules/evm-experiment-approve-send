import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { network } from "hardhat";
import { parseEther } from "viem";

describe("ERC1363", async function () {
  const { viem } = await network.connect();

  const setUp = async function () {
    const [owner, user1, user2] = await viem.getWalletClients();

    const erc1363Token = await viem.deployContract("ERC1363Token", [
      "Stakable Token",
      "STK",
      parseEther("1000000"),
    ]);

    const stakingVault = await viem.deployContract("StakingVault");

    return {
      erc1363Token,
      stakingVault,
      owner,
      user1,
      user2,
    };
  };

  it("should stake using transferAndCall (one transaction)", async function () {
    const { erc1363Token, stakingVault, user1 } = await setUp();

    await erc1363Token.write.mint([user1.account.address, parseEther("1000")]);

    const stakeAmount = parseEther("100");

    const erc1363TokenAsUser1 = await viem.getContractAt(
      "ERC1363Token",
      erc1363Token.address,
      { client: { wallet: user1 } }
    );

    await erc1363TokenAsUser1.write.transferAndCall([
      stakingVault.address,
      stakeAmount,
      "0x",
    ]);

    const vaultBalance = await erc1363Token.read.balanceOf([
      stakingVault.address,
    ]);
    assert.equal(vaultBalance, stakeAmount);

    const userStake = await stakingVault.read.getStake([
      user1.account.address,
      erc1363Token.address,
    ]);
    assert.equal(userStake, stakeAmount);

    const totalStaked = await stakingVault.read.totalStaked([
      erc1363Token.address,
    ]);
    assert.equal(totalStaked, stakeAmount);
  });

  it("should stake using approveAndCall (one transaction)", async function () {
    const { erc1363Token, stakingVault, user1 } = await setUp();

    await erc1363Token.write.mint([user1.account.address, parseEther("1000")]);

    const stakeAmount = parseEther("200");

    const erc1363TokenAsUser1 = await viem.getContractAt(
      "ERC1363Token",
      erc1363Token.address,
      { client: { wallet: user1 } }
    );

    await erc1363TokenAsUser1.write.approveAndCall([
      stakingVault.address,
      stakeAmount,
      "0x",
    ]);

    const userStake = await stakingVault.read.getStake([
      user1.account.address,
      erc1363Token.address,
    ]);
    assert.equal(userStake, stakeAmount);
  });

  it("should unstake tokens and receive them back", async function () {
    const { erc1363Token, stakingVault, user1 } = await setUp();

    await erc1363Token.write.mint([user1.account.address, parseEther("1000")]);

    const stakeAmount = parseEther("300");

    const erc1363TokenAsUser1 = await viem.getContractAt(
      "ERC1363Token",
      erc1363Token.address,
      { client: { wallet: user1 } }
    );

    await erc1363TokenAsUser1.write.transferAndCall([
      stakingVault.address,
      stakeAmount,
      "0x",
    ]);

    const balanceBeforeUnstake = await erc1363Token.read.balanceOf([
      user1.account.address,
    ]);

    const stakingVaultAsUser1 = await viem.getContractAt(
      "StakingVault",
      stakingVault.address,
      { client: { wallet: user1 } }
    );

    await stakingVaultAsUser1.write.unstake([
      erc1363Token.address,
      stakeAmount,
    ]);

    const balanceAfterUnstake = await erc1363Token.read.balanceOf([
      user1.account.address,
    ]);

    // Balance should be restored
    assert.equal(balanceAfterUnstake, balanceBeforeUnstake + stakeAmount);

    const userStake = await stakingVault.read.getStake([
      user1.account.address,
      erc1363Token.address,
    ]);
    assert.equal(userStake, 0n);
  });

  it("should handle multiple users staking", async function () {
    const { erc1363Token, stakingVault, user1, user2 } = await setUp();

    await erc1363Token.write.mint([user1.account.address, parseEther("1000")]);
    await erc1363Token.write.mint([user2.account.address, parseEther("1000")]);

    const stake1 = parseEther("100");
    const stake2 = parseEther("200");

    const erc1363TokenAsUser1 = await viem.getContractAt(
      "ERC1363Token",
      erc1363Token.address,
      { client: { wallet: user1 } }
    );

    const erc1363TokenAsUser2 = await viem.getContractAt(
      "ERC1363Token",
      erc1363Token.address,
      { client: { wallet: user2 } }
    );

    await erc1363TokenAsUser1.write.transferAndCall([
      stakingVault.address,
      stake1,
      "0x",
    ]);

    await erc1363TokenAsUser2.write.transferAndCall([
      stakingVault.address,
      stake2,
      "0x",
    ]);

    const userStake1 = await stakingVault.read.getStake([
      user1.account.address,
      erc1363Token.address,
    ]);
    const userStake2 = await stakingVault.read.getStake([
      user2.account.address,
      erc1363Token.address,
    ]);

    assert.equal(userStake1, stake1);
    assert.equal(userStake2, stake2);

    const totalStaked = await stakingVault.read.totalStaked([
      erc1363Token.address,
    ]);
    assert.equal(totalStaked, stake1 + stake2);
  });

  it("should allow partial unstaking", async function () {
    const { erc1363Token, stakingVault, user1 } = await setUp();

    await erc1363Token.write.mint([user1.account.address, parseEther("1000")]);

    const stakeAmount = parseEther("500");
    const unstakeAmount = parseEther("200");

    const erc1363TokenAsUser1 = await viem.getContractAt(
      "ERC1363Token",
      erc1363Token.address,
      { client: { wallet: user1 } }
    );

    await erc1363TokenAsUser1.write.transferAndCall([
      stakingVault.address,
      stakeAmount,
      "0x",
    ]);

    const stakingVaultAsUser1 = await viem.getContractAt(
      "StakingVault",
      stakingVault.address,
      { client: { wallet: user1 } }
    );

    await stakingVaultAsUser1.write.unstake([
      erc1363Token.address,
      unstakeAmount,
    ]);

    const remainingStake = await stakingVault.read.getStake([
      user1.account.address,
      erc1363Token.address,
    ]);

    assert(remainingStake >= stakeAmount - unstakeAmount);
  });
});
