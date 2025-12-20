import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";
import { parseEther } from "viem";

/**
 * Deployment module for EIP-7702 BatchExecutor
 *
 * This deploys:
 * 1. BatchExecutor - Delegation target for EOAs
 * 2. Vault - For testing deposits
 * 3. MockERC20 - Test token
 *
 * Usage:
 *   npm run deploy:eip7702
 *
 * Once deployed, test EIP-7702 on Sepolia:
 *   npm run test:7702
 */
const BatchExecutorModule = buildModule("BatchExecutorModule", (m) => {
  // Get deployer account
  const deployer = m.getAccount(0);

  // Configuration parameters
  const tokenName = m.getParameter("tokenName", "Test Token");
  const tokenSymbol = m.getParameter("tokenSymbol", "TEST");
  const initialSupply = m.getParameter("initialSupply", parseEther("1000000"));

  // Deploy BatchExecutor (delegation target)
  const batchExecutor = m.contract("BatchExecutor");

  // Deploy Vault (for deposits)
  const vault = m.contract("Vault");

  // Deploy test token
  const token = m.contract("MockERC20", [tokenName, tokenSymbol, 18n]);

  // Mint initial supply to deployer
  m.call(token, "mint", [deployer, initialSupply]);

  return { batchExecutor, vault, token };
});

export default BatchExecutorModule;
