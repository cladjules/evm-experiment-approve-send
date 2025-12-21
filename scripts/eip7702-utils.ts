import { createWalletClient, http, type WalletClient } from "viem";
import { privateKeyToAccount, type PrivateKeyAccount } from "viem/accounts";
import { sepolia } from "viem/chains";
import type { PublicClient, Chain } from "viem";
import "dotenv/config";

/**
 * Shared utilities for EIP-7702 operations
 */

/**
 * Get chain object from chainId
 */
function getChainFromId(chainId: number): Chain {
  // Add more chains as needed
  const chains: Record<number, Chain> = {
    11155111: sepolia,
  };

  return chains[chainId] || sepolia;
}

/**
 * Create a wallet client with the account for EIP-7702 operations
 */
export function createEIP7702WalletClient(chainId?: number): {
  walletClient: WalletClient;
  account: PrivateKeyAccount;
} {
  const account = privateKeyToAccount(`0x${process.env.TESTNET_PRIVATE_KEY}`);
  const walletClient = createWalletClient({
    account,
    chain: chainId ? getChainFromId(chainId) : sepolia,
    transport: http(
      `https://eth-sepolia.g.alchemy.com/v2/${process.env.ALCHEMY_API_KEY}`
    ),
  });

  return { walletClient, account };
}

/**
 * Sign and send a transaction to delegate EOA code to a contract
 *
 * @param walletClient - Wallet client with account
 * @param account - Account to sign with
 * @param publicClient - Public client (unused, kept for compatibility)
 * @param contractAddress - Address to delegate to
 * @param chainId - Chain ID
 * @returns Authorization object
 */
export async function delegateToContract(
  walletClient: WalletClient,
  account: PrivateKeyAccount,
  publicClient: PublicClient,
  contractAddress: `0x${string}`,
  chainId: number
) {
  const prepared = await walletClient.prepareAuthorization({
    account,
    contractAddress,
    chainId,
    executor: "self",
  });

  const authorization = await account.signAuthorization(prepared);

  return { authorization };
}

/**
 * Revoke EIP-7702 delegation by delegating to address(0)
 * According to EIP-7702 spec: "If address is 0x00...00, clear the account's code"
 *
 * @param walletClient - Wallet client with account
 * @param account - Account to sign with
 * @param publicClient - Public client for reading nonce and waiting for tx
 * @param chainId - Chain ID
 */
export async function revokeDelegation(
  walletClient: WalletClient,
  account: PrivateKeyAccount,
  publicClient: PublicClient,
  chainId: number
): Promise<`0x${string}`> {
  console.log("\n🔄 Revoking EIP-7702 delegation...");
  console.log("   Method: Delegating to address(0) to clear code\n");

  // Use delegateToContract with address(0) to create revocation authorization
  const { authorization } = await delegateToContract(
    walletClient,
    account,
    publicClient,
    "0x0000000000000000000000000000000000000000",
    chainId
  );

  console.log(
    "   Authorization to: 0x0000000000000000000000000000000000000000"
  );

  // Send transaction with revoke authorization
  const revokeTx = await walletClient.sendTransaction({
    account,
    to: account.address,
    value: 0n,
    data: "0x",
    authorizationList: [authorization],
    type: "eip7702",
    chain: getChainFromId(chainId),
  });

  console.log("⏳ Waiting for revocation confirmation...");
  await publicClient.waitForTransactionReceipt({ hash: revokeTx });
  console.log(`✅ Transaction confirmed: ${revokeTx}\n`);

  return revokeTx;
}
