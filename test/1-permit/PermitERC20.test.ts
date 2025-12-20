import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { network } from "hardhat";
import { parseEther, getAddress } from "viem";

describe("PermitERC20", async function () {
  const { viem } = await network.connect();
  const publicClient = await viem.getPublicClient();

  const setUp = async function () {
    const [owner, user1, user2] = await viem.getWalletClients();

    const permitToken = await viem.deployContract("PermitERC20", [
      "Permit Token",
      "PRT",
      parseEther("1000000"),
    ]);

    const tokenVault = await viem.deployContract("contracts/Vault.sol:Vault");

    return { permitToken, tokenVault, owner, user1, user2 };
  };

  it("should permit then deposit in vault (2 operations)", async function () {
    const { permitToken, tokenVault, user1 } = await setUp();

    await permitToken.write.mint([user1.account.address, parseEther("1000")]);

    const amount = parseEther("300");
    const deadline = BigInt(Math.floor(Date.now() / 1000) + 3600);

    const name = await permitToken.read.name();
    const chainId = await publicClient.getChainId();

    const domain = {
      name,
      version: "1",
      chainId,
      verifyingContract: getAddress(permitToken.address),
    };

    const types = {
      Permit: [
        { name: "owner", type: "address" },
        { name: "spender", type: "address" },
        { name: "value", type: "uint256" },
        { name: "nonce", type: "uint256" },
        { name: "deadline", type: "uint256" },
      ],
    };

    const nonce = await permitToken.read.nonces([user1.account.address]);

    const message = {
      owner: getAddress(user1.account.address),
      spender: getAddress(tokenVault.address),
      value: amount,
      nonce,
      deadline,
    };

    const signature = await user1.signTypedData({
      domain,
      types,
      primaryType: "Permit",
      message,
    });

    const r = `0x${signature.slice(2, 66)}` as `0x${string}`;
    const s = `0x${signature.slice(66, 130)}` as `0x${string}`;
    const v = parseInt(signature.slice(130, 132), 16);

    const permitTokenAsUser1 = await viem.getContractAt(
      "PermitERC20",
      permitToken.address,
      { client: { wallet: user1 } }
    );

    // Operation 1: permit
    await permitTokenAsUser1.write.permit([
      user1.account.address,
      tokenVault.address,
      amount,
      deadline,
      v,
      r,
      s,
    ]);

    const tokenVaultAsUser1 = await viem.getContractAt(
      "Vault",
      tokenVault.address,
      { client: { wallet: user1 } }
    );

    // Operation 2: deposit
    await tokenVaultAsUser1.write.deposit([permitToken.address, amount]);

    const vaultBalance = await tokenVault.read.getBalance([
      permitToken.address,
      user1.account.address,
    ]);
    assert.equal(vaultBalance, amount);
  });

  it("should reject expired permit", async function () {
    const { permitToken, tokenVault, user1 } = await setUp();

    await permitToken.write.mint([user1.account.address, parseEther("1000")]);

    const amount = parseEther("100");
    const deadline = BigInt(Math.floor(Date.now() / 1000) - 3600); // Expired

    const name = await permitToken.read.name();
    const chainId = await publicClient.getChainId();

    const domain = {
      name,
      version: "1",
      chainId,
      verifyingContract: getAddress(permitToken.address),
    };

    const types = {
      Permit: [
        { name: "owner", type: "address" },
        { name: "spender", type: "address" },
        { name: "value", type: "uint256" },
        { name: "nonce", type: "uint256" },
        { name: "deadline", type: "uint256" },
      ],
    };

    const nonce = await permitToken.read.nonces([user1.account.address]);

    const message = {
      owner: getAddress(user1.account.address),
      spender: getAddress(tokenVault.address),
      value: amount,
      nonce,
      deadline,
    };

    const signature = await user1.signTypedData({
      domain,
      types,
      primaryType: "Permit",
      message,
    });

    const r = `0x${signature.slice(2, 66)}` as `0x${string}`;
    const s = `0x${signature.slice(66, 130)}` as `0x${string}`;
    const v = parseInt(signature.slice(130, 132), 16);

    const permitTokenAsUser1 = await viem.getContractAt(
      "PermitERC20",
      permitToken.address,
      { client: { wallet: user1 } }
    );

    await assert.rejects(async () => {
      await permitTokenAsUser1.write.permit([
        user1.account.address,
        tokenVault.address,
        amount,
        deadline,
        v,
        r,
        s,
      ]);
    }, /ERC2612ExpiredSignature|expired/i);
  });

  it("should increment nonce after permit", async function () {
    const { permitToken, user1, user2 } = await setUp();

    await permitToken.write.mint([user1.account.address, parseEther("1000")]);

    const initialNonce = await permitToken.read.nonces([user1.account.address]);
    assert.equal(initialNonce, 0n);

    const amount = parseEther("100");
    const deadline = BigInt(Math.floor(Date.now() / 1000) + 3600);

    const name = await permitToken.read.name();
    const chainId = await publicClient.getChainId();

    const domain = {
      name,
      version: "1",
      chainId,
      verifyingContract: getAddress(permitToken.address),
    };

    const types = {
      Permit: [
        { name: "owner", type: "address" },
        { name: "spender", type: "address" },
        { name: "value", type: "uint256" },
        { name: "nonce", type: "uint256" },
        { name: "deadline", type: "uint256" },
      ],
    };

    const message = {
      owner: getAddress(user1.account.address),
      spender: getAddress(user2.account.address),
      value: amount,
      nonce: initialNonce,
      deadline,
    };

    const signature = await user1.signTypedData({
      domain,
      types,
      primaryType: "Permit",
      message,
    });

    const r = `0x${signature.slice(2, 66)}` as `0x${string}`;
    const s = `0x${signature.slice(66, 130)}` as `0x${string}`;
    const v = parseInt(signature.slice(130, 132), 16);

    const permitTokenAsUser1 = await viem.getContractAt(
      "PermitERC20",
      permitToken.address,
      { client: { wallet: user1 } }
    );

    await permitTokenAsUser1.write.permit([
      user1.account.address,
      user2.account.address,
      amount,
      deadline,
      v,
      r,
      s,
    ]);

    const newNonce = await permitToken.read.nonces([user1.account.address]);
    assert.equal(newNonce, 1n);
  });
});
