import type { Abi, Address } from "viem";
import { productConfig } from "./hyperevm";

export const NOTE_ISSUER_ABI = [
  {
    type: "function",
    name: "issue",
    stateMutability: "nonpayable",
    inputs: [
      { name: "seriesId", type: "uint256" },
      { name: "principal", type: "uint256" },
      { name: "fixedReceiver", type: "address" },
      { name: "floatingReceiver", type: "address" }
    ],
    outputs: []
  },
  {
    type: "function",
    name: "redeemFixed",
    stateMutability: "nonpayable",
    inputs: [
      { name: "seriesId", type: "uint256" },
      { name: "principal", type: "uint256" }
    ],
    outputs: []
  },
  {
    type: "function",
    name: "redeemFloating",
    stateMutability: "nonpayable",
    inputs: [
      { name: "seriesId", type: "uint256" },
      { name: "amount", type: "uint256" }
    ],
    outputs: []
  }
] as const satisfies Abi;

export const ERC20_APPROVE_ABI = [
  {
    type: "function",
    name: "allowance",
    stateMutability: "view",
    inputs: [
      { name: "owner", type: "address" },
      { name: "spender", type: "address" }
    ],
    outputs: [{ name: "", type: "uint256" }]
  },
  {
    type: "function",
    name: "approve",
    stateMutability: "nonpayable",
    inputs: [
      { name: "spender", type: "address" },
      { name: "value", type: "uint256" }
    ],
    outputs: [{ name: "", type: "bool" }]
  }
] as const satisfies Abi;

export const noteIssuerAddress =
  productConfig.deployments.noteIssuer as Address | null;

export const collateralAddress =
  productConfig.deployments.collateral as Address | null;

export const basisVaultAddress =
  productConfig.deployments.basisVault as Address | null;

export const fundingAdapterAddress =
  productConfig.deployments.fundingAdapter as Address | null;

export const defaultSeriesId = productConfig.deployments.defaultSeriesId;
