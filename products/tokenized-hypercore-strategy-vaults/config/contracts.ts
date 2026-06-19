export type DeployedAddress = `0x${string}`;

export type StrataCoreContracts = {
  asset: DeployedAddress | null;
  hyperCoreAdapter: DeployedAddress | null;
  vault: DeployedAddress | null;
};

export const contractAddresses: { hyperevmTestnet: StrataCoreContracts } = {
  hyperevmTestnet: {
    asset: null,
    hyperCoreAdapter: null,
    vault: null
  }
} as const;

export const marketIds = {
  hypePerp: "0x461c837d581f746e741149ebf7d80f7a05b1548ffed7f80a03c460cdd7d4ef18"
} as const;

export const mockUsdcAbi = [
  {
    type: "function",
    name: "approve",
    stateMutability: "nonpayable",
    inputs: [
      { name: "spender", type: "address" },
      { name: "amount", type: "uint256" }
    ],
    outputs: [{ name: "", type: "bool" }]
  }
] as const;

export const vaultAbi = [
  {
    type: "function",
    name: "deposit",
    stateMutability: "nonpayable",
    inputs: [
      { name: "assets", type: "uint256" },
      { name: "receiver", type: "address" }
    ],
    outputs: [{ name: "shares", type: "uint256" }]
  },
  {
    type: "function",
    name: "queueManagerAction",
    stateMutability: "nonpayable",
    inputs: [
      { name: "market", type: "bytes32" },
      { name: "notional", type: "uint256" },
      { name: "leverageBps", type: "uint256" },
      { name: "actionHash", type: "bytes32" }
    ],
    outputs: [{ name: "id", type: "bytes32" }]
  },
  {
    type: "function",
    name: "submitQueuedCoreWriterAction",
    stateMutability: "nonpayable",
    inputs: [
      { name: "queuedActionId", type: "bytes32" },
      { name: "action", type: "bytes" }
    ],
    outputs: [{ name: "coreWriterActionId", type: "bytes32" }]
  },
  {
    type: "function",
    name: "withdraw",
    stateMutability: "nonpayable",
    inputs: [
      { name: "assets", type: "uint256" },
      { name: "receiver", type: "address" },
      { name: "owner", type: "address" }
    ],
    outputs: [{ name: "shares", type: "uint256" }]
  },
  {
    type: "function",
    name: "previewDeposit",
    stateMutability: "view",
    inputs: [{ name: "assets", type: "uint256" }],
    outputs: [{ name: "shares", type: "uint256" }]
  },
  {
    type: "function",
    name: "setPause",
    stateMutability: "nonpayable",
    inputs: [{ name: "paused", type: "bool" }],
    outputs: []
  },
  {
    type: "function",
    name: "emergencyClose",
    stateMutability: "nonpayable",
    inputs: [],
    outputs: []
  },
  {
    type: "function",
    name: "totalAssets",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint256" }]
  }
] as const;
