import type { PoolAssetConfig, VaultConfig } from "../../config/vault.config";

export type InvestorCredential = {
  wallet: string;
  legalName: string;
  jurisdiction: string;
  status: "approved" | "pending" | "blocked";
  qualifiedPurchaser: boolean;
  currentExposureUsd: number;
};

export type TransferPolicyInput = {
  amountUsd: number;
  trancheId: string;
  investor: InvestorCredential;
  config: VaultConfig;
};

export type TransferDecision = {
  allowed: boolean;
  reason: string;
};

export type WaterfallScenario = VaultConfig["repaymentScenario"];

export type WaterfallDistribution = {
  recipient: string;
  amountUsd: number;
};

export type WaterfallResult = {
  distributions: WaterfallDistribution[];
  residualUsd: number;
  unpaidUsd: number;
};

export type LaunchReadinessItem = {
  label: string;
  state: "ready" | "blocked" | "prototype";
  detail: string;
};

export type TransactionReadiness = {
  canStageIntent: boolean;
  canSubmitDevnetTransaction: boolean;
  missingComponents: string[];
  blockerText: string;
};

export const mockCredentials: InvestorCredential[] = [
  {
    wallet: "F6j2UkVeil1111111111111111111111111111111",
    legalName: "North Pier Credit Fund",
    jurisdiction: "NZ",
    status: "approved",
    qualifiedPurchaser: true,
    currentExposureUsd: 950_000,
  },
  {
    wallet: "9xmAUSVeil2222222222222222222222222222222",
    legalName: "Southern Cross Treasury",
    jurisdiction: "AU",
    status: "approved",
    qualifiedPurchaser: true,
    currentExposureUsd: 2_040_000,
  },
  {
    wallet: "HgKycVeil33333333333333333333333333333333",
    legalName: "Unverified Family Office",
    jurisdiction: "US-Retail",
    status: "pending",
    qualifiedPurchaser: false,
    currentExposureUsd: 0,
  },
];

export function getPoolSummary(config: VaultConfig) {
  const totalPrincipalUsd = config.assets.reduce((sum, asset) => sum + asset.principalUsd, 0);
  const netAssetValueUsd = config.assets.reduce(
    (sum, asset) => sum + (asset.principalUsd * asset.advanceRateBps) / 10_000,
    0,
  );
  const expectedLossBps = weightedAverage(config.assets, "expectedLossBps");
  const weightedMaturityDays = Math.round(weightedAverage(config.assets, "maturityDays"));
  const delinquentPrincipal = config.assets
    .filter((asset) => asset.status === "delinquent" || asset.status === "defaulted")
    .reduce((sum, asset) => sum + asset.principalUsd, 0);

  return {
    totalPrincipalUsd,
    netAssetValueUsd,
    reserveUsd: (netAssetValueUsd * config.pool.reserveRatioBps) / 10_000,
    expectedLossBps,
    weightedMaturityDays,
    delinquencyBps: totalPrincipalUsd === 0 ? 0 : (delinquentPrincipal / totalPrincipalUsd) * 10_000,
  };
}

export function trancheSnapshots(config: VaultConfig) {
  return config.tranches.map((tranche) => ({
    ...tranche,
    extensions: config.token2022Extensions,
  }));
}

export function evaluateTransferPolicy(input: TransferPolicyInput): TransferDecision {
  const tranche = input.config.tranches.find((candidate) => candidate.id === input.trancheId);

  if (!tranche) {
    return { allowed: false, reason: "Selected tranche is not configured for this pool." };
  }

  if (input.amountUsd <= 0) {
    return { allowed: false, reason: "Transfer amount must be positive." };
  }

  if (input.investor.status !== "approved") {
    return { allowed: false, reason: "This wallet is not approved for the selected tranche." };
  }

  if (!input.investor.qualifiedPurchaser) {
    return { allowed: false, reason: "Investor credential is missing qualified purchaser status." };
  }

  if (!input.config.pool.allowedJurisdictions.includes(input.investor.jurisdiction)) {
    return { allowed: false, reason: "Investor jurisdiction is not permitted for this pool." };
  }

  const maxExposureUsd =
    (poolNotionalCapUsd(input.config.pool, input.config.tranches) *
      input.config.pool.maxInvestorConcentrationBps) /
    10_000;
  if (input.investor.currentExposureUsd + input.amountUsd > maxExposureUsd) {
    return { allowed: false, reason: "Transfer would exceed investor concentration cap." };
  }

  return {
    allowed: true,
    reason: `${tranche.name} order passed credential, jurisdiction, purchaser status, and concentration checks.`,
  };
}

export function calculateWaterfall(scenario: WaterfallScenario): WaterfallResult {
  const values = [
    scenario.incomingPaymentUsd,
    scenario.servicingFeeUsd,
    scenario.seniorInterestDueUsd,
    scenario.seniorPrincipalDueUsd,
    scenario.reserveTopUpUsd,
    scenario.juniorPrincipalDueUsd,
  ];

  if (values.some((value) => !Number.isFinite(value) || value < 0)) {
    throw new Error("Waterfall inputs must be finite, non-negative USD amounts.");
  }

  let remaining = scenario.incomingPaymentUsd;
  const distributions: WaterfallDistribution[] = [];
  let unpaidUsd = 0;

  const pay = (recipient: string, requestedUsd: number) => {
    const amountUsd = Math.min(remaining, requestedUsd);
    remaining -= amountUsd;
    unpaidUsd += requestedUsd - amountUsd;
    distributions.push({ recipient, amountUsd });
  };

  pay("Servicing fee", scenario.servicingFeeUsd);
  pay("Senior interest", scenario.seniorInterestDueUsd);
  pay("Senior principal", scenario.seniorPrincipalDueUsd);
  pay("Reserve top-up", scenario.reserveTopUpUsd);
  pay("Junior principal", scenario.juniorPrincipalDueUsd);

  if (remaining > 0) {
    distributions.push({ recipient: "Issuer residual", amountUsd: remaining });
    remaining = 0;
  }

  return { distributions, residualUsd: remaining, unpaidUsd };
}

export function getLaunchReadiness(config: VaultConfig): LaunchReadinessItem[] {
  return [
    {
      label: "Anchor vault",
      state: config.addresses.rwaVaultProgram ? "prototype" : "blocked",
      detail: config.addresses.rwaVaultProgram
        ? `Program ${config.addresses.rwaVaultProgram} builds locally; devnet deployment is pending executable compatibility.`
        : "Program ID is not configured.",
    },
    {
      label: "Wallet UX",
      state: "ready",
      detail: "Phantom and Solflare adapters connect on devnet; order signing stays disabled until eligibility passes.",
    },
    {
      label: "Transfer policy",
      state: config.addresses.transferHookProgram ? "ready" : "prototype",
      detail: config.addresses.transferHookProgram
        ? `Hook program ${config.addresses.transferHookProgram}`
        : "Credential, jurisdiction, purchaser, and concentration logic is tested locally; hook program ID is pending.",
    },
    {
      label: "Waterfall escrow",
      state: config.addresses.waterfallProgram ? "ready" : "prototype",
      detail: config.addresses.waterfallProgram
        ? `Waterfall program ${config.addresses.waterfallProgram}`
        : "Repayment order is modeled and unit-tested; full escrow instruction integration is still pending.",
    },
    {
      label: "Token-2022 mints",
      state: config.addresses.seniorTrancheMint && config.addresses.juniorTrancheMint ? "ready" : "blocked",
      detail:
        config.addresses.seniorTrancheMint && config.addresses.juniorTrancheMint
          ? `Senior mint ${config.addresses.seniorTrancheMint} and junior mint ${config.addresses.juniorTrancheMint} are recorded.`
          : "Devnet mint deployment requires a funded payer; confidential-transfer initializer support remains a caveat.",
    },
    {
      label: "Auditor access",
      state: config.addresses.auditorViewAuthority ? "ready" : "prototype",
      detail: config.addresses.auditorViewAuthority
        ? `Auditor authority ${config.addresses.auditorViewAuthority}`
        : "Auditor disclosure key management is not finalized.",
    },
  ];
}

export function getTransactionReadiness(config: VaultConfig): TransactionReadiness {
  const missingComponents = [
    { label: "executable vault program", value: config.addresses.rwaVaultProgram },
    { label: "registry program", value: config.addresses.registryProgram },
    { label: "transfer-hook program", value: config.addresses.transferHookProgram },
    { label: "repayment waterfall program", value: config.addresses.waterfallProgram },
    { label: "senior tranche mint", value: config.addresses.seniorTrancheMint },
    { label: "junior tranche mint", value: config.addresses.juniorTrancheMint },
    { label: "repayment escrow", value: config.addresses.repaymentEscrow },
    { label: "auditor view authority", value: config.addresses.auditorViewAuthority },
  ]
    .filter((component) => !component.value)
    .map((component) => component.label);

  const canSubmitDevnetTransaction = missingComponents.length === 0;

  return {
    canStageIntent: true,
    canSubmitDevnetTransaction,
    missingComponents,
    blockerText: canSubmitDevnetTransaction
      ? "All configured devnet components are present for transaction submission."
      : `Devnet transaction submission is disabled until ${humanList(missingComponents)} ${
          missingComponents.length === 1 ? "is" : "are"
        } deployed and recorded.`,
  };
}

export function token2022MintPlan(config: VaultConfig) {
  return config.tranches.map((tranche) => ({
    trancheId: tranche.id,
    symbol: tranche.symbol,
    decimals: 6,
    extensions: {
      confidentialTransfer: config.token2022Extensions.confidentialTransfer,
      transferHook: config.token2022Extensions.transferHook,
      defaultAccountStateFrozen: config.token2022Extensions.defaultAccountStateFrozen,
      metadataPointer: config.token2022Extensions.metadataPointer,
      permanentDelegate: config.token2022Extensions.permanentDelegate,
      transferFeeBasisPoints: config.pool.transferFeeBps,
    },
  }));
}

export function formatMoney(value: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(value);
}

export function formatPercent(bps: number) {
  return `${(bps / 100).toFixed(2)}%`;
}

function weightedAverage(assets: PoolAssetConfig[], key: "expectedLossBps" | "maturityDays") {
  const totalPrincipal = assets.reduce((sum, asset) => sum + asset.principalUsd, 0);
  if (totalPrincipal === 0) return 0;
  return assets.reduce((sum, asset) => sum + asset[key] * asset.principalUsd, 0) / totalPrincipal;
}

function poolNotionalCapUsd(pool: VaultConfig["pool"], tranches: VaultConfig["tranches"]) {
  const trancheCap = tranches.reduce((sum, tranche) => sum + tranche.targetSizeUsd, 0);
  const impliedReserveMultiple = pool.reserveRatioBps === 0 ? 1 : 10_000 / pool.reserveRatioBps;
  return Math.max(trancheCap, 1_000_000 * impliedReserveMultiple);
}

function humanList(items: string[]) {
  if (items.length === 0) return "no remaining components";
  if (items.length === 1) return items[0];
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}
