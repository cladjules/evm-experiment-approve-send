# ERC-20 Approve-Transfer Patterns - Complete Implementation

This repository demonstrates **3 different patterns** to optimize ERC-20 token approval and transfer flows, eliminating the traditional two-step "approve + transfer" user experience.

Based on the article: [How to Perform Approve-Transfer for ERC-20 Tokens in One Flow](https://medium.com/@cladjules/how-to-perform-approve-send-for-erc-20-tokens-in-one-flow-4be9b0c17bbe)

> ⚠️ **DISCLAIMER**: All contracts and scripts have been tested on **Sepolia testnet only**. None of the contracts have been professionally audited. **Use at your own risk.** Do not deploy to production without proper security audits and testing.

## 📁 Repository Structure

```
contracts/
├── 1-permit/             # Pattern 1: EIP-2612 Permit
│   ├── PermitERC20.sol
│   └── PermitERC20.t.sol
├── 2-erc1363/            # Pattern 2: Payable tokens
│   ├── ERC1363.sol
│   ├── ERC1363.t.sol
│   └── StakingVault.sol
├── 3-eip7702/            # Pattern 3: EIP-7702 EOA Delegation ⭐
│   ├── BatchExecutor.sol      # Delegation target for batch execution
│   ├── BatchExecutor.t.sol    # Solidity tests
│   └── mocks/
│       └── MockERC20.sol      # Test ERC20 token
└── Vault.sol             # Shared vault for deposits

test/
├── 1-permit/
│   └── PermitERC20.test.ts
├── 2-erc1363/
│   └── ERC1363.test.ts
└── 3-eip7702/
    └── BatchExecutor.test.ts

ignition/modules/         # Hardhat Ignition deployment scripts
```

---

## 🎯 Pattern Overview

### 1️⃣ Permit Pattern (EIP-2612)

**Gasless approvals via off-chain signatures**

```solidity
// File: contracts/1-permit/PermitERC20.sol
```

- ✅ Industry standard with wide support
- ✅ No approval transaction needed
- ✅ Users sign off-chain, dApp submits on-chain
- ❌ Only works if token supports EIP-2612

**Example Usage:**

```typescript
// 1. User signs permit off-chain (gasless)
const { v, r, s } = ethers.Signature.from(
  await user.signTypedData({
    domain,
    types: { Permit: [...] },
    message: { owner, spender: vaultAddress, value, nonce, deadline }
  })
);

// 2. DApp submits permit + vault deposit in one transaction
await token.permit(owner, vaultAddress, amount, deadline, v, r, s);
await vault.deposit(tokenAddress, amount);
// Vault calls transferFrom() to pull approved tokens
```

---

### 2️⃣ ERC1363 Pattern

**Payable tokens with callback functionality**

```solidity
// File: contracts/2-erc1363/ERC1363.sol
// Uses OpenZeppelin's ERC1363 implementation (v5.1.0+)
import "@openzeppelin/contracts/token/ERC20/extensions/ERC1363.sol";
```

- ✅ Perfect for payment systems
- ✅ Automatic receiver notification
- ✅ Pass custom data with transfers
- ✅ Uses OpenZeppelin's audited implementation (available since v5.1.0)
- ✅ Includes ERC165 interface detection support
- ❌ Requires token modification

**Example Usage:**

```solidity
// Transfer to vault and automatically stake
token.transferAndCall(stakingVault, amount, customData);

// Vault automatically processes the stake
contract StakingVault is IERC1363Receiver {
    function onTransferReceived(
        address operator,
        address from,
        uint256 amount,
        bytes calldata data
    ) external returns (bytes4) {
        // Automatically stake tokens - no separate approve needed!
        stakes[from][msg.sender] += amount;
        emit Staked(from, msg.sender, amount);
        return this.onTransferReceived.selector;
    }
}
```

---

### 3️⃣ EIP-7702 Pattern ⭐ **RECOMMENDED**

**EOA Code Delegation for Batch Execution**

```solidity
// File: contracts/3-eip7702/BatchExecutor.sol
```

- ✅ **Works with ANY existing ERC-20 token** (USDT, USDC, DAI, etc.)
- ✅ **No token modifications needed**
- ✅ **Keep your existing EOA address** - no migration required
- ✅ Simple architecture - no EntryPoint, bundler, or complex infrastructure
- ✅ Gas paid from EOA's existing ETH balance
- ✅ Temporary delegation - revert to normal EOA anytime
- ✅ **Live on Sepolia** - ready to use now on supported networks

**Example Usage:**

```typescript
// 1. Sign authorization to delegate EOA code to BatchExecutor
const { authorization } = await delegateToContract(
  walletClient,
  account,
  publicClient,
  batchExecutorAddress,
  chainId
);

// 2. Prepare batch execution data
const executeBatchData = encodeFunctionData({
  abi: batchExecutor.abi,
  functionName: "executeBatch",
  args: [
    [tokenAddress, vaultAddress], // targets
    [0n, 0n], // values
    [approveCalldata, depositCalldata], // calldatas
  ],
});

// 3. Send transaction with authorization list
const tx = await walletClient.sendTransaction({
  account,
  to: account.address, // Call your own EOA!
  data: executeBatchData,
  authorizationList: [authorization],
  chain: sepolia,
});

// 4. What happens:
// - EOA's code temporarily set to BatchExecutor
// - executeBatch() runs with EOA as msg.sender
// - token.approve() called from EOA
// - vault.deposit() called from EOA (vault pulls tokens)
// - All atomic - succeed or fail together

// 5. Revoke delegation to restore EOA
await revokeDelegation(walletClient, account, publicClient, chainId);
```

**How It Works:**

```solidity
contract BatchExecutor {
    function executeBatch(
        address[] calldata targets,
        uint256[] calldata values,
        bytes[] calldata calldatas
    ) external payable returns (bytes[] memory results) {
        // Execute multiple calls atomically
        // When EOA delegates to this contract:
        // - msg.sender = EOA in all batched calls
        // - No separate account needed
        // - Gas paid from EOA balance
        for (uint256 i = 0; i < targets.length; i++) {
            (bool success, bytes memory result) = targets[i].call{value: values[i]}(calldatas[i]);
            require(success, "Call failed");
            results[i] = result;
        }
    }
}
```

**Benefits:**

- ✅ Works with ANY existing ERC-20 token (no token modifications needed)
- ✅ Keep existing EOA address (no account migration)
- ✅ Simple architecture - native protocol feature
- ✅ Atomic batching - multiple operations in one transaction
- ✅ Gas efficient - direct execution
- ✅ Forward-compatible with future account abstraction

---

## 📊 Comparison Table

| Pattern         | New Token Required | Works with Legacy Tokens | Keep EOA Address | Infrastructure Needed | Production Ready  |
| --------------- | ------------------ | ------------------------ | ---------------- | --------------------- | ----------------- |
| **1. Permit**   | ✅ Yes             | ❌ No                    | ✅ Yes           | None                  | ✅ Yes            |
| **2. ERC1363**  | ✅ Yes             | ❌ No                    | ✅ Yes           | None                  | ✅ Yes            |
| **3. EIP-7702** | ❌ No              | ✅ **Yes**               | ✅ **Yes**       | None                  | ✅ Live (Sepolia) |

---

## 💡 Which Pattern Should You Choose?

### If you're deploying a NEW token:

1. ✅ **Implement Permit (EIP-2612)** - Industry standard, gasless approvals
2. ✅ Add **ERC1363** if you need payment callbacks

### If you're building a dApp with EXISTING tokens:

1. 🌟 **Use EIP-7702 (Pattern 3) if your network supports it** - Universal solution, works with any ERC-20, keeps EOA address, live on Sepolia
2. ✅ Use **Permit (Pattern 1)** for tokens that support it (USDC, DAI, etc.)
3. ⚠️ Fallback to traditional approve + transfer for legacy tokens

### Recommendation:

→ **Pattern 3 (EIP-7702)** if your network supports it - works universally without token modifications or account migration  
→ **Pattern 1 (Permit)** for supported tokens on networks without EIP-7702  
→ **Pattern 2 (ERC1363)** for new token deployments with payment callbacks

---

## 🚀 Quick Start

### Installation

```bash
npm install
```

### Compile All Contracts

```bash
npx hardhat compile
```

### Run All Tests

```bash
# Run all tests
npm test

# Run specific pattern tests
npx hardhat test test/1-permit/PermitERC20.test.ts
npx hardhat test test/2-erc1363/ERC1363.test.ts
npx hardhat test test/3-eip7702/BatchExecutor.test.ts
```

---

## 🌐 Deploy and Test on Sepolia

### Pattern 3: EIP-7702 BatchExecutor (Recommended)

Deploy and test the EIP-7702 pattern on Ethereum Sepolia with **LIVE EIP-7702 support**:

#### Prerequisites

Setup your `.env` file with:

```bash
TESTNET_PRIVATE_KEY=your_private_key_without_0x_prefix
ALCHEMY_API_KEY=your_alchemy_api_key
EXPLORER_API_KEY=your_etherscan_api_key  # Optional, for verification
```

Get testnet ETH: [Sepolia Faucet](https://sepoliafaucet.com/)

#### Deployment Steps

**Step 1: Deploy Contracts**

```bash
npm run deploy:eip7702
```

**What Gets Deployed:**

- ✅ BatchExecutor - Delegation target for EOAs
- ✅ Vault - For testing deposits
- ✅ MockERC20 - Test token with initial supply
- ✅ Addresses saved to `ignition/deployments/chain-11155111/deployed_addresses.json`

**Step 2: Execute Batch Transaction (Real EIP-7702!)**

```bash
npm run test:7702
```

This uses **real EIP-7702** with authorization delegation! The script will:

1. Read contract addresses from deployment file automatically
2. Sign an authorization to delegate your EOA code to BatchExecutor
3. Execute approve + deposit atomically in one transaction
4. Your EOA calls executeBatch on ITSELF (with delegated code)
5. Revoke delegation automatically - leave EOA clean
6. Keep your existing EOA address - no migration needed!

**Step 3: Withdraw from Vault**

```bash
npm run withdraw:7702
```

Withdraws tokens from the vault back to your EOA. Also demonstrates the delegation lifecycle:

- Creates delegation if needed
- Executes withdrawal
- Revokes delegation when complete

**Step 4: Revoke Delegation (Optional)**

```bash
npm run revoke:7702
```

Manually revoke any active EIP-7702 delegation to restore your EOA to normal state. Note: All scripts automatically revoke delegation after completing their operations, so this is typically only needed for manual cleanup.

#### View Deployed Addresses

```bash
cat ignition/deployments/chain-11155111/deployed_addresses.json
```

Example output:

```json
{
  "BatchExecutorModule#BatchExecutor": "0x...",
  "BatchExecutorModule#Vault": "0x...",
  "BatchExecutorModule#MockERC20": "0x..."
}
```

#### Verify Contracts

```bash
npm run verify
```

### How Hardhat Ignition Works

**Automatic Address Management:**

- ✅ Saves deployed addresses to `ignition/deployments/chain-{id}/deployed_addresses.json`
- ✅ Scripts read addresses automatically - no manual config needed
- ✅ Reuses existing deployments on subsequent runs
- ✅ Handles deployment state and verification
- ✅ Works across different chains automatically

**Benefits:**

- No manual address copying
- No environment variables for contract addresses
- Idempotent deployments (safe to re-run)
- Deployment state tracked by Hardhat

### EIP-7702 Status

**✅ LIVE on Sepolia!**

- Real EIP-7702 delegation available NOW
- EOA can delegate code to BatchExecutor
- EOA calls executeBatch on ITSELF
- Operations execute atomically from your EOA context
- Keep your existing EOA address - no migration needed!

---

## 📂 Files Overview

### Pattern 1: Permit (EIP-2612)

```
contracts/1-permit/
├── PermitERC20.sol          # ERC20 with gasless permit
└── PermitERC20.t.sol        # Solidity tests

test/1-permit/
└── PermitERC20.test.ts      # TypeScript tests

ignition/modules/
└── PermitERC20.ts           # Deployment module
```

### Pattern 2: ERC1363 (Payable Tokens)

```
contracts/2-erc1363/
├── ERC1363.sol              # ERC1363Token using OpenZeppelin's implementation
├── StakingVault.sol         # Example staking vault with ERC1363 callbacks
└── ERC1363.t.sol            # Solidity tests

test/2-erc1363/
└── ERC1363.test.ts          # TypeScript tests

ignition/modules/
└── ERC1363.ts               # Deployment module
```

**Note:** This implementation uses OpenZeppelin's audited ERC1363 extension (available since v5.1.0), which provides:

- `transferAndCall` and `transferFromAndCall` for receiver callbacks
- `approveAndCall` for spender callbacks
- ERC165 interface detection
- `IERC1363Receiver` and `IERC1363Spender` interfaces from `@openzeppelin/contracts/interfaces/`

### Pattern 3: EIP-7702 (EOA Delegation) ⭐

```
contracts/3-eip7702/
├── BatchExecutor.sol        # Delegation target for batch execution
├── BatchExecutor.t.sol      # Solidity tests
└── mocks/
    └── MockERC20.sol        # Test ERC20 token

test/3-eip7702/
└── BatchExecutor.test.ts    # TypeScript tests demonstrating the concept

scripts/
├── eip7702-utils.ts         # Shared utilities for EIP-7702 operations
├── execute-7702-batch.ts    # Execute approve + deposit batch
├── withdraw-from-vault.ts   # Withdraw from vault
└── revoke-7702-delegation.ts # Manually revoke delegation

ignition/modules/
└── BatchExecutor.ts         # Deployment module (BatchExecutor + Vault + Token)
```

---

## 🧪 Test Results

All patterns have comprehensive test coverage with TypeScript (Hardhat) tests:

```
✅ 11 TypeScript tests passing
   - 3 Permit tests
   - 5 ERC1363 tests
   - 3 EIP-7702 tests
```

**Note:** The `.t.sol` files in the contracts directories are Hardhat-compatible test contracts that can be called from the TypeScript tests, not Foundry/Forge tests.

**Pattern Breakdown:**

- Pattern 1 (Permit): Signature validation, nonce management, vault integration
- Pattern 2 (ERC1363): Callback functionality, staking integration
- Pattern 3 (EIP-7702): Batch execution, atomicity, EOA delegation concept

---

## 🔒 Security Considerations

### ⚠️ IMPORTANT DISCLAIMERS

- **Testing**: All contracts and scripts have been tested on **Sepolia testnet only**
- **Audits**: **None of the contracts have been professionally audited**
- **Purpose**: These are **educational implementations** for demonstration purposes
- **Production Use**: **DO NOT deploy to production without:**
  - Comprehensive security audits from reputable firms
  - Extensive testing on testnets and mainnet forks
  - Additional security hardening and edge case coverage
  - Understanding all risks and implications

### All Patterns

- ✅ Comprehensive test coverage
- ✅ Based on OpenZeppelin contracts v5.4.0
- ✅ Reentrancy protection where needed
- ⚠️ **Educational implementations - audit before production use**
- ⚠️ **Use at your own risk**

### Pattern-Specific Notes

**1. Permit (EIP-2612)**

- ⚠️ Set reasonable signature expiration deadlines
- ⚠️ Watch for signature replay attacks across chains
- ✅ Nonce prevents replay within same chain

**2. ERC1363**

- ⚠️ Callback reentrancy protection required
- ⚠️ Validate callback return values
- ✅ Follows Checks-Effects-Interactions pattern

**3. EIP-7702**

- ✅ EOA retains full control - can revoke delegation anytime
- ✅ Delegation is per-EOA (protocol enforced)
- ✅ No migration risk - keep existing EOA address
- ✅ Live on Sepolia - ready for testing
- ✅ Simple security model - no additional infrastructure
- ✅ Scripts automatically revoke delegation after operations
- ⚠️ Delegation indicator may persist on Sepolia Etherscan (testnet behavior)

---

## 🚀 NPM Scripts

### Build & Test

```bash
# Run all tests (Solidity + TypeScript)
npm test
```

### Deploy to Sepolia

```bash
npm run deploy:permit      # Pattern 1: Permit
npm run deploy:erc1363     # Pattern 2: ERC1363
npm run deploy:eip7702     # Pattern 3: EIP-7702 (Recommended)
npm run verify             # Verify contracts on Etherscan
```

### EIP-7702 Scripts (Sepolia)

```bash
npm run test:7702          # Execute approve + deposit batch
npm run withdraw:7702      # Withdraw from vault
npm run revoke:7702        # Manually revoke delegation (optional)
```

**EIP-7702 Delegation Lifecycle:**

Each script manages its own delegation lifecycle:

1. **Delegate** → Sign authorization to delegate EOA code
2. **Execute** → Perform operations with delegated code
3. **Revoke** → Restore EOA to normal state

All scripts automatically revoke delegation after completing their operations, leaving your EOA clean.

---

## 📚 Additional Resources

### ERC Standards

- [EIP-2612: Permit Extension](https://eips.ethereum.org/EIPS/eip-2612)
- [ERC-1363: Payable Token](https://eips.ethereum.org/EIPS/eip-1363)
- [EIP-7702: Set EOA Account Code](https://eips.ethereum.org/EIPS/eip-7702)

### EIP-7702 Resources

- [EIP-7702 Specification](https://eips.ethereum.org/EIPS/eip-7702)
- [Vitalik's Explanation](https://twitter.com/VitalikButerin/status/1785342827170615532)
- [Account Abstraction Roadmap](https://ethereum.org/en/roadmap/account-abstraction/)

### Development Tools

- [OpenZeppelin Contracts](https://docs.openzeppelin.com/contracts/)
- [Hardhat Ignition Documentation](https://hardhat.org/ignition)
- [Viem Documentation](https://viem.sh)

### Articles & Tutorials

- [Original Medium Article](https://medium.com/@cladjules/how-to-perform-approve-transfer-for-erc-20-tokens-in-one-flow-4be9b0c17bbe)

---

## 📄 License

MIT License - see [LICENSE](LICENSE) file for details

## 👤 Author

[@cladjules](https://medium.com/@cladjules)

## 🤝 Contributing

Contributions, issues, and feature requests are welcome! Feel free to check the [issues page](../../issues).

---

**⚡ Quick Summary:**

For **new tokens**: Use Permit (Pattern 1) + optional ERC1363 (Pattern 2)  
For **existing tokens on supported networks**: Use EIP-7702 (Pattern 3) - works with any ERC-20!  
For **existing tokens on other networks**: Use Permit where supported, traditional approve+transfer otherwise
