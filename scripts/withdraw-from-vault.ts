import { network } from "hardhat";
import { formatEther } from "viem";
import { sepolia } from "viem/chains";
import * as fs from "fs";
import * as path from "path";
import { fileURLToPath } from "url";
import "dotenv/config";
import {
  createEIP7702WalletClient,
  revokeDelegation,
} from "./eip7702-utils.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Get chain object from chainId
 */
function getChainFromId(chainId: number) {
  const chains: Record<number, typeof sepolia> = {
    11155111: sepolia,
  };
  return chains[chainId] || sepolia;
}

/**
 * Script: Withdraw from Vault
 * Network: Ethereum Sepolia
 *
 * This script withdraws tokens from the vault back to your EOA.
 *
 * EIP-7702 Pattern: This script is fully independent!
 * - Creates its own EIP-7702 authorization (if needed for batch withdrawal)
 * - Or uses standard transaction for simple withdrawal
 * - Revokes any delegation after completion
 * - Leaves EOA in clean state
 *
 * Prerequisites:
 * - Have deposited tokens in the vault
 *
 * Usage:
 *   npm run withdraw:7702
 */ function getDeployedAddresses(chainId: number) {
  const deploymentPath = path.join(
    __dirname,
    "..",
    "ignition",
    "deployments",
    `chain-${chainId}`,
    "deployed_addresses.json"
  );

  if (!fs.existsSync(deploymentPath)) {
    throw new Error(
      `No deployment found for chain ${chainId}.\n` +
        `Please deploy first:\n` +
        `  npm run deploy:eip7702`
    );
  }

  const deployed = JSON.parse(fs.readFileSync(deploymentPath, "utf8"));
  return {
    batchExecutor: deployed[
      "BatchExecutorModule#BatchExecutor"
    ] as `0x${string}`,
    vault: deployed["BatchExecutorModule#Vault"] as `0x${string}`,
    token: deployed["BatchExecutorModule#MockERC20"] as `0x${string}`,
  };
}

async function main() {
  console.log("💸 Withdrawing from Vault\n");

  const { viem } = await network.connect();
  const chainId = await viem.getPublicClient().then((c) => c.getChainId());

  // Read deployed addresses from Hardhat Ignition
  const addresses = getDeployedAddresses(chainId);
  const VAULT_ADDRESS = addresses.vault;
  const TOKEN_ADDRESS = addresses.token;
  const BATCH_EXECUTOR_ADDRESS = addresses.batchExecutor;

  if (!VAULT_ADDRESS || !TOKEN_ADDRESS || !BATCH_EXECUTOR_ADDRESS) {
    console.error("❌ Could not find deployed addresses!");
    console.error("   Make sure you deployed using: npm run deploy:eip7702");
    process.exit(1);
  }

  console.log("✅ Loaded deployed addresses from Hardhat Ignition\n");

  // Create wallet client with private key
  const { walletClient, account } = createEIP7702WalletClient();

  const publicClient = await viem.getPublicClient();
  const userAddress = account.address;

  console.log("📍 Configuration:");
  console.log("   User:", userAddress);
  console.log("   Vault:", VAULT_ADDRESS);
  console.log("   Token:", TOKEN_ADDRESS);
  console.log();

  // Get contract instances
  const vault = await viem.getContractAt(
    "contracts/Vault.sol:Vault",
    VAULT_ADDRESS
  );
  const token = await viem.getContractAt(
    "contracts/3-eip7702/mocks/MockERC20.sol:MockERC20",
    TOKEN_ADDRESS
  );

  // Check vault balance
  const vaultBalance = await vault.read.getBalance([
    TOKEN_ADDRESS,
    userAddress,
  ]);
  console.log("💰 Current Vault Balance:");
  console.log(`   ${formatEther(vaultBalance)} tokens\n`);

  if (vaultBalance === 0n) {
    console.log("❌ No tokens in vault to withdraw!");
    console.log("   Deposit first using: npm run test:7702");
    process.exit(1);
  }

  // Withdraw full vault balance (no env variable needed)
  const withdrawAmount = vaultBalance;

  // Check token balance before
  const tokenBalanceBefore = await token.read.balanceOf([userAddress]);

  // Withdraw using standard transaction
  console.log(
    `ℹ️  Withdrawing ${formatEther(withdrawAmount)} tokens from vault\n`
  );

  const tx = await vault.write.withdraw([TOKEN_ADDRESS, withdrawAmount], {
    account,
    chain: getChainFromId(Number(chainId)),
  });

  console.log("⏳ Waiting for confirmation...");
  const receipt = await publicClient.waitForTransactionReceipt({ hash: tx });
  console.log(`✅ Transaction confirmed: ${receipt.transactionHash}\n`);

  // Check balances after
  const tokenBalanceAfter = await token.read.balanceOf([userAddress]);
  const vaultBalanceAfter = await vault.read.getBalance([
    TOKEN_ADDRESS,
    userAddress,
  ]);

  console.log("💰 Balances After:");
  console.log(
    `   Token balance: ${formatEther(tokenBalanceAfter)} tokens (+${formatEther(
      tokenBalanceAfter - tokenBalanceBefore
    )})`
  );
  console.log(
    `   Vault balance: ${formatEther(vaultBalanceAfter)} tokens (-${formatEther(
      withdrawAmount
    )})\n`
  );

  if (vaultBalanceAfter === 0n) {
    console.log("✅ All tokens withdrawn from vault!");
  } else {
    console.log(
      `💡 Remaining in vault: ${formatEther(vaultBalanceAfter)} tokens`
    );
  }

  // Always revoke any delegation to leave EOA clean
  await revokeDelegation(walletClient, account, publicClient, Number(chainId));

  console.log("\n📚 About EIP-7702 Pattern:");
  console.log("   ⚡ Each script manages its own delegation lifecycle!");
  console.log("   1. Both scripts can create authorization if needed");
  console.log("   2. Both scripts revoke delegation after completion");
  console.log("   3. EOA is always left in clean state");
  console.log("   4. Scripts are fully independent");
  console.log("\n   Benefits:");
  console.log("   ✅ No persistent delegation between operations");
  console.log("   ✅ Each operation is self-contained");
  console.log("   ✅ Clear security model - clean state");
  console.log("   ✅ No coordination needed between scripts");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
