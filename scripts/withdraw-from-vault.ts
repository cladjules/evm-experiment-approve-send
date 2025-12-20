import { network } from "hardhat";
import { parseEther, formatEther } from "viem";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * Script: Withdraw from Vault
 * Network: Ethereum Sepolia
 *
 * This script withdraws tokens from the vault back to your EOA.
 *
 * Prerequisites:
 * - Have deposited tokens in the vault
 *
 * Usage:
 *   npm run withdraw:7702
 */

function getDeployedAddresses(chainId: number) {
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
    vault: deployed["BatchExecutorModule#Vault"] as `0x${string}`,
    token: deployed["BatchExecutorModule#MockERC20"] as `0x${string}`,
  };
}

async function main() {
  console.log("💸 Withdrawing from Vault\n");

  const WITHDRAW_AMOUNT = process.env.WITHDRAW_AMOUNT;

  const { viem } = await network.connect();
  const chainId = await viem.getPublicClient().then((c) => c.getChainId());

  // Read deployed addresses from Hardhat Ignition
  const addresses = getDeployedAddresses(chainId);
  const VAULT_ADDRESS = addresses.vault;
  const TOKEN_ADDRESS = addresses.token;

  if (!VAULT_ADDRESS || !TOKEN_ADDRESS) {
    console.error("❌ Could not find deployed addresses!");
    console.error(
      "   Make sure you deployed using: npm run deploy:eip7702"
    );
    process.exit(1);
  }

  console.log("✅ Loaded deployed addresses from Hardhat Ignition\n");
  const publicClient = await viem.getPublicClient();
  const [wallet] = await viem.getWalletClients();
  const userAddress = wallet.account.address;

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

  // Determine withdraw amount
  let withdrawAmount: bigint;
  if (WITHDRAW_AMOUNT) {
    withdrawAmount = parseEther(WITHDRAW_AMOUNT);
    if (withdrawAmount > vaultBalance) {
      console.log(
        `⚠️  Requested ${formatEther(withdrawAmount)} but only ${formatEther(
          vaultBalance
        )} available`
      );
      console.log("   Withdrawing full balance instead\n");
      withdrawAmount = vaultBalance;
    }
  } else {
    withdrawAmount = vaultBalance;
  }

  console.log(`📤 Withdrawing ${formatEther(withdrawAmount)} tokens...\n`);

  // Check token balance before
  const tokenBalanceBefore = await token.read.balanceOf([userAddress]);

  // Withdraw
  const tx = await vault.write.withdraw([TOKEN_ADDRESS, withdrawAmount], {
    account: wallet.account,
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
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
