import { network } from "hardhat";
import { parseEther, encodeFunctionData, formatEther } from "viem";
import { sepolia } from "viem/chains";
import * as fs from "fs";
import * as path from "path";
import { fileURLToPath } from "url";
import "dotenv/config";
import {
  createEIP7702WalletClient,
  delegateToContract,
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
 * Script: Execute EIP-7702 Batch Approve + Deposit
 * Network: Ethereum Sepolia
 * Pattern: EIP-7702 EOA Delegation
 *
 * This script uses EIP-7702 to:
 * 1. Sign an authorization to temporarily delegate EOA code to BatchExecutor
 * 2. Send a transaction with authorizationList
 * 3. EOA calls executeBatch on ITSELF (with delegated code)
 * 4. All operations execute atomically from EOA context
 *
 * EIP-7702 STATUS: ✅ LIVE on Sepolia!
 *
 * Prerequisites:
 * - Deploy contracts: npx hardhat ignition deploy ignition/modules/BatchExecutor.ts --network sepolia
 *
 * Usage:
 *   npx hardhat run scripts/execute-7702-batch.ts --network sepolia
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
    batchExecutor: deployed[
      "BatchExecutorModule#BatchExecutor"
    ] as `0x${string}`,
    vault: deployed["BatchExecutorModule#Vault"] as `0x${string}`,
    token: deployed["BatchExecutorModule#MockERC20"] as `0x${string}`,
  };
}

async function main() {
  console.log("🚀 EIP-7702 Batch Execution Demo\n");
  console.log("⚡ Using EIP-7702 with authorization delegation\n");

  const networkConnection = await network.connect();
  const chainId = await networkConnection.viem
    .getPublicClient()
    .then((c) => c.getChainId());

  // Read deployed addresses from Hardhat Ignition
  const addresses = getDeployedAddresses(chainId);
  const BATCH_EXECUTOR_ADDRESS = addresses.batchExecutor;
  const VAULT_ADDRESS = addresses.vault;
  const TOKEN_ADDRESS = addresses.token;

  if (!BATCH_EXECUTOR_ADDRESS || !VAULT_ADDRESS || !TOKEN_ADDRESS) {
    console.error("❌ Could not find deployed addresses!");
    console.error(
      "   Make sure you deployed using ignition/modules/BatchExecutor.ts"
    );
    process.exit(1);
  }

  console.log("✅ Loaded deployed addresses from Hardhat Ignition\n");

  const { viem } = networkConnection;
  const publicClient = await viem.getPublicClient();

  // Create wallet client with private key for signAuthorization support
  const { walletClient, account } = createEIP7702WalletClient();

  const userAddress = account.address;

  console.log("📍 Configuration:");
  console.log("   User (EOA):", userAddress);
  console.log("   BatchExecutor:", BATCH_EXECUTOR_ADDRESS);
  console.log("   Vault:", VAULT_ADDRESS);
  console.log("   Token:", TOKEN_ADDRESS);
  console.log();

  // Get contract instances
  const batchExecutor = await viem.getContractAt(
    "contracts/3-eip7702/BatchExecutor.sol:BatchExecutor",
    BATCH_EXECUTOR_ADDRESS
  );
  const vault = await viem.getContractAt(
    "contracts/Vault.sol:Vault",
    VAULT_ADDRESS
  );
  const token = await viem.getContractAt(
    "contracts/3-eip7702/mocks/MockERC20.sol:MockERC20",
    TOKEN_ADDRESS
  );

  // Amount to deposit
  const depositAmount = parseEther("100");

  // Check balances before
  console.log("💰 Balances Before:");
  const tokenBalance = await token.read.balanceOf([userAddress]);
  console.log(`   Token balance: ${formatEther(tokenBalance)} tokens`);
  const vaultBalance = await vault.read.getBalance([
    TOKEN_ADDRESS,
    userAddress,
  ]);
  console.log(`   Vault balance: ${formatEther(vaultBalance)} tokens\n`);

  if (tokenBalance < depositAmount) {
    console.log("⚠️  Insufficient token balance. Minting tokens...");
    const mintTx = await token.write.mint([userAddress, depositAmount * 2n], {
      account,
    });
    await publicClient.waitForTransactionReceipt({ hash: mintTx });
    console.log("✅ Minted tokens\n");
  }

  // Prepare batch execution
  console.log("🔨 Preparing batch execution:");
  console.log(`   1. approve(${VAULT_ADDRESS}, ${formatEther(depositAmount)})`);
  console.log(
    `   2. vault.deposit(${TOKEN_ADDRESS}, ${formatEther(depositAmount)})\n`
  );

  const targets = [TOKEN_ADDRESS, VAULT_ADDRESS];
  const values = [0n, 0n];
  const calldatas = [
    // Call 1: Approve vault to spend tokens
    encodeFunctionData({
      abi: token.abi,
      functionName: "approve",
      args: [VAULT_ADDRESS, depositAmount],
    }),
    // Call 2: Deposit to vault
    encodeFunctionData({
      abi: vault.abi,
      functionName: "deposit",
      args: [TOKEN_ADDRESS, depositAmount],
    }),
  ];

  console.log("📤 Executing batch transaction...");
  console.log("⚡ Signing authorization and delegating code\n");

  // Sign authorization to delegate to BatchExecutor
  const { authorization } = await delegateToContract(
    walletClient,
    account,
    publicClient,
    BATCH_EXECUTOR_ADDRESS,
    Number(chainId)
  );

  console.log("✅ Signed authorization:");
  console.log(`   Delegate to: ${BATCH_EXECUTOR_ADDRESS}`);
  console.log(`   Chain ID: ${chainId}`);

  // Prepare the executeBatch call
  // Important: We call executeBatch on OUR OWN ADDRESS (userAddress)
  // because our EOA's code is now temporarily pointing to BatchExecutor
  const executeBatchData = encodeFunctionData({
    abi: batchExecutor.abi,
    functionName: "executeBatch",
    args: [targets, values, calldatas],
  });

  console.log("📤 Sending transaction with authorization list...");
  console.log(`   Calling: ${userAddress} (your own EOA!)`);
  console.log("   With delegated code from BatchExecutor\n");

  // Step 3: Send transaction with authorizationList
  const tx = await walletClient.sendTransaction({
    account,
    to: userAddress,
    data: executeBatchData,
    authorizationList: [authorization],
    chain: getChainFromId(Number(chainId)),
  });

  console.log("⏳ Waiting for confirmation...");
  const receipt = await publicClient.waitForTransactionReceipt({ hash: tx });
  console.log(`✅ Transaction confirmed: ${receipt.transactionHash}\n`);

  // Check balances after
  console.log("💰 Balances After:");
  const tokenBalanceAfter = await token.read.balanceOf([userAddress]);
  console.log(`   Token balance: ${formatEther(tokenBalanceAfter)} tokens`);
  const vaultBalanceAfter = await vault.read.getBalance([
    TOKEN_ADDRESS,
    userAddress,
  ]);
  console.log(`   Vault balance: ${formatEther(vaultBalanceAfter)} tokens\n`);

  // Verify results
  const expectedTokenBalance = tokenBalance - depositAmount;
  const expectedVaultBalance = vaultBalance + depositAmount;

  if (
    tokenBalanceAfter === expectedTokenBalance &&
    vaultBalanceAfter === expectedVaultBalance
  ) {
    console.log("✅ Success! Batch execution completed correctly");
    console.log(`   - Tokens decreased by ${formatEther(depositAmount)}`);
    console.log(`   - Vault increased by ${formatEther(depositAmount)}`);
  } else {
    console.log("❌ Unexpected balances!");
  }

  // Revoke delegation to leave EOA clean
  await revokeDelegation(walletClient, account, publicClient, Number(chainId));

  console.log("\n📚 About EIP-7702:");
  console.log("   ✅ You just used EIP-7702!");
  console.log(
    "   1. Your EOA signed an authorization to delegate to BatchExecutor"
  );
  console.log("   2. Transaction included authorizationList field");
  console.log("   3. Your EOA's code temporarily pointed to BatchExecutor");
  console.log("   4. You called executeBatch on YOUR OWN ADDRESS");
  console.log("   5. Operations executed atomically from your EOA context");
  console.log("   6. Delegation was revoked - EOA is clean again!");
  console.log("\n   ⚡ Pattern: Delegate → Execute → Revoke");
  console.log("   - Each script manages its own delegation lifecycle");
  console.log("   - Authorization created at start of operation");
  console.log("   - Revocation sent after operation completes");
  console.log("   - EOA left in clean state (no persistent code)");
  console.log("\n   Benefits:");
  console.log("   ✅ Works with any ERC-20 token (no modifications needed)");
  console.log("   ✅ Keep your existing EOA address");
  console.log("   ✅ No complex infrastructure needed");
  console.log("   ✅ Gas paid from your EOA's ETH balance");
  console.log("   ✅ Clean state after each operation");
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
