import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";
import { parseEther } from "viem";

/**
 * Ignition module for deploying PermitERC20 token and helper contracts
 * Pattern 2: Permit (EIP-2612) - Gasless approvals via off-chain signatures
 */
export default buildModule("PermitERC20Module", (m) => {
  const name = m.getParameter("name", "Permit Token");
  const symbol = m.getParameter("symbol", "PMT");
  const initialSupply = m.getParameter("initialSupply", parseEther("1000000"));

  // Deploy the ERC20 token with permit functionality
  const permitToken = m.contract("PermitERC20", [name, symbol, initialSupply]);

  // Deploy vault for testing
  const tokenVault = m.contract("contracts/Vault.sol:Vault");

  return { permitToken, tokenVault };
});
