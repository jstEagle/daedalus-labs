import deploymentConfig from "../../../config/deployments.json";

export const deployments = deploymentConfig;

export const policyManagerAbi = [
  {
    type: "function",
    name: "quotePremium",
    stateMutability: "view",
    inputs: [
      { name: "payoutCap", type: "uint256" },
      { name: "duration", type: "uint256" },
    ],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "purchasePolicy",
    stateMutability: "nonpayable",
    inputs: [
      { name: "market", type: "bytes32" },
      { name: "protectedNotional", type: "uint256" },
      { name: "liquidationPrice", type: "uint256" },
      { name: "payoutCap", type: "uint256" },
      { name: "duration", type: "uint256" },
    ],
    outputs: [{ name: "policyId", type: "uint256" }],
  },
] as const;

export const erc20Abi = [
  {
    type: "function",
    name: "approve",
    stateMutability: "nonpayable",
    inputs: [
      { name: "spender", type: "address" },
      { name: "amount", type: "uint256" },
    ],
    outputs: [{ name: "", type: "bool" }],
  },
] as const;

export const riskPoolAbi = [
  {
    type: "function",
    name: "deposit",
    stateMutability: "nonpayable",
    inputs: [{ name: "amount", type: "uint256" }],
    outputs: [],
  },
] as const;

export const claimsAbi = [
  {
    type: "function",
    name: "claim",
    stateMutability: "nonpayable",
    inputs: [{ name: "policyId", type: "uint256" }],
    outputs: [],
  },
] as const;
