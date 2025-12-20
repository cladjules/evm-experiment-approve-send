import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";
import { parseEther } from "viem";

/**
 * Ignition module for deploying ERC1363 token and StakingVault
 * Pattern 3: ERC1363 - Payable tokens with one-transaction staking
 */
export default buildModule("ERC1363Module", (m) => {
  const name = m.getParameter("name", "Stakable Token");
  const symbol = m.getParameter("symbol", "STK");
  const initialSupply = m.getParameter("initialSupply", parseEther("1000000"));

  // Deploy the ERC1363 token
  const erc1363Token = m.contract("ERC1363Token", [
    name,
    symbol,
    initialSupply,
  ]);

  // Deploy StakingVault for demonstrating one-transaction staking
  const stakingVault = m.contract("StakingVault");

  return { erc1363Token, stakingVault };
});
