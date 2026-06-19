export type TrancheConfig = {
  id: string;
  name: string;
  seniority: "senior" | "junior" | "reserve";
  symbol: string;
  targetSizeUsd: number;
  couponBps: number;
  lockupDays: number;
};

export type PoolAssetConfig = {
  id: string;
  debtorClass: string;
  jurisdiction: string;
  principalUsd: number;
  advanceRateBps: number;
  expectedLossBps: number;
  maturityDays: number;
  status: "current" | "delinquent" | "defaulted";
  documentHash: string;
};

export type VaultConfig = {
  network: {
    cluster: "devnet" | "localnet";
    rpcUrl: string;
    commitment: "processed" | "confirmed" | "finalized";
  };
  pool: {
    id: string;
    name: string;
    issuer: string;
    currency: "USDC";
    advanceRateBps: number;
    managementFeeBps: number;
    transferFeeBps: number;
    reserveRatioBps: number;
    maxInvestorConcentrationBps: number;
    allowedJurisdictions: string[];
  };
  token2022Extensions: {
    confidentialTransfer: boolean;
    transferHook: boolean;
    defaultAccountStateFrozen: boolean;
    metadataPointer: boolean;
    permanentDelegate: boolean;
    transferFee: boolean;
  };
  tranches: TrancheConfig[];
  assets: PoolAssetConfig[];
  repaymentScenario: {
    incomingPaymentUsd: number;
    seniorPrincipalDueUsd: number;
    seniorInterestDueUsd: number;
    juniorPrincipalDueUsd: number;
    servicingFeeUsd: number;
    reserveTopUpUsd: number;
  };
  addresses: {
    rwaVaultProgram: string;
    registryProgram: string | null;
    waterfallProgram: string | null;
    transferHookProgram: string | null;
    seniorTrancheMint: string | null;
    juniorTrancheMint: string | null;
    repaymentEscrow: string | null;
    auditorViewAuthority: string | null;
  };
};

export const vaultConfig: VaultConfig = {
  network: {
    cluster: "devnet",
    rpcUrl: "https://solana-devnet.api.onfinality.io/public",
    commitment: "confirmed",
  },
  pool: {
    id: "VC-AR-2026-01",
    name: "Asia Pacific Trade Receivables 2026-01",
    issuer: "VeilCredit Capital SPC",
    currency: "USDC",
    advanceRateBps: 8200,
    managementFeeBps: 85,
    transferFeeBps: 20,
    reserveRatioBps: 900,
    maxInvestorConcentrationBps: 2500,
    allowedJurisdictions: ["NZ", "AU", "SG", "US-QP"],
  },
  token2022Extensions: {
    confidentialTransfer: true,
    transferHook: true,
    defaultAccountStateFrozen: true,
    metadataPointer: true,
    permanentDelegate: true,
    transferFee: true,
  },
  tranches: [
    {
      id: "senior",
      name: "Senior notes",
      seniority: "senior",
      symbol: "vSNR",
      targetSizeUsd: 7_500_000,
      couponBps: 920,
      lockupDays: 30,
    },
    {
      id: "junior",
      name: "Junior reserve notes",
      seniority: "junior",
      symbol: "vJNR",
      targetSizeUsd: 1_250_000,
      couponBps: 1550,
      lockupDays: 90,
    },
  ],
  assets: [
    {
      id: "INV-2041",
      debtorClass: "Investment-grade importer",
      jurisdiction: "SG",
      principalUsd: 1_850_000,
      advanceRateBps: 8200,
      expectedLossBps: 110,
      maturityDays: 41,
      status: "current",
      documentHash: "0x9e8d7f022a56aa4025274bb8f09d5f3f4f68de4b64c4a13e2b6b4ea1e63f4b11",
    },
    {
      id: "INV-2077",
      debtorClass: "Logistics receivable",
      jurisdiction: "AU",
      principalUsd: 2_400_000,
      advanceRateBps: 8000,
      expectedLossBps: 145,
      maturityDays: 58,
      status: "current",
      documentHash: "0xc35d3443fbd841fd1ecf6a2b0d943bc5c0a59ec041f5fb19dbe24538c06061a0",
    },
    {
      id: "INV-2110",
      debtorClass: "Retail distributor",
      jurisdiction: "NZ",
      principalUsd: 1_150_000,
      advanceRateBps: 7800,
      expectedLossBps: 210,
      maturityDays: 72,
      status: "delinquent",
      documentHash: "0x550a02ef4eb142773cfa33a3895075165f2f63c68903e4c031d556c1c053c44c",
    },
  ],
  repaymentScenario: {
    incomingPaymentUsd: 980_000,
    seniorPrincipalDueUsd: 600_000,
    seniorInterestDueUsd: 64_000,
    juniorPrincipalDueUsd: 180_000,
    servicingFeeUsd: 18_000,
    reserveTopUpUsd: 40_000,
  },
  addresses: {
    rwaVaultProgram: "6m7yFVyMq1Wh7PzawMnn2cNivSdmL1yFuSX7kBjvRdoJ",
    registryProgram: null,
    waterfallProgram: null,
    transferHookProgram: null,
    seniorTrancheMint: "8D4uVtjP26JNgwF5DDsbN6oJf5gopxF3JmPGJkoWXiz2",
    juniorTrancheMint: "6PhXZZY6EJz3aWQXQpybqy7CmtHDsp6V2CgtZJsVfn6W",
    repaymentEscrow: null,
    auditorViewAuthority: null,
  },
};
