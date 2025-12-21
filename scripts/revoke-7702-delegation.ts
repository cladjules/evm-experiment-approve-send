import { network } from "hardhat";
import "dotenv/config";
import {
  createEIP7702WalletClient,
  revokeDelegation,
} from "./eip7702-utils.js";

/**
 * Script: Revoke EIP-7702 Delegation
 * Network: Ethereum Sepolia
 *
 * This script revokes any active EIP-7702 delegation on your EOA by:
 * 1. Signing an authorization to delegate to address(0)
 * 2. Sending a transaction with the revoke authorization
 * 3. Restoring your EOA to normal (no delegated code)
 *
 * Usage:
 *   npx hardhat run scripts/revoke-7702-delegation.ts --network sepolia
 */

async function main() {
  console.log("🔄 EIP-7702 Delegation Revocation\n");

  const networkConnection = await network.connect();
  const chainId = await networkConnection.viem
    .getPublicClient()
    .then((c) => c.getChainId());

  const { viem } = networkConnection;
  const publicClient = await viem.getPublicClient();

  // Create wallet client with private key for signAuthorization support
  const { walletClient, account } = createEIP7702WalletClient();

  const userAddress = account.address;

  console.log("📍 Configuration:");
  console.log("   User (EOA):", userAddress);
  console.log("   Chain ID:", chainId);
  console.log("   Network: Sepolia Testnet\n");

  // Check current code at EOA address
  const currentCode = await publicClient.getCode({ address: userAddress });

  if (!currentCode || currentCode === "0x") {
    console.log("ℹ️  Your EOA has no delegated code");
    console.log("   Nothing to revoke - already in normal state\n");
    return;
  }

  console.log("⚠️  Your EOA currently has delegated code:");
  console.log(`   Code length: ${currentCode.length} bytes`);
  console.log(`   Code preview: ${currentCode.slice(0, 66)}...\n`);

  // Revoke delegation
  await revokeDelegation(walletClient, account, publicClient, Number(chainId));

  // Check code after revocation
  const codeAfter = await publicClient.getCode({
    address: userAddress,
    blockTag: "latest",
  });

  if (!codeAfter || codeAfter === "0x") {
    console.log("✅ Success! Your EOA is now back to normal state");
    console.log("   No delegated code attached\n");
  } else {
    console.log("⚠️  Checking delegation status...");
    console.log(`   Code: ${codeAfter}`);
    console.log(
      "\n   If still showing delegated, check Etherscan in a few moments."
    );
    console.log("   The delegation may take time to clear from cache.\n");
  }

  console.log("📚 About EIP-7702 Revocation:");
  console.log(
    "   - Revocation is done by delegating to address(0) with signed authorization"
  );
  console.log(
    "   - According to EIP-7702 spec, this clears the delegation indicator"
  );
  console.log("   - Your EOA returns to normal account behavior");
  console.log("   - You can delegate again anytime in the future\n");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
