import rawConfig from "../config/pocketvault.config.json";

export type PocketVaultConfig = Omit<typeof rawConfig, "compression" | "deployment"> & {
  deployment: {
    status: "not_deployed" | "deployed";
    programKeypairAddress: string;
    programKeypairPath: string;
    lastDeploySignature: string | null;
  };
  compression: Omit<typeof rawConfig.compression, "merkleTreeAddress"> & {
    merkleTreeAddress: string | null;
  };
};

export const pocketVaultConfig: PocketVaultConfig = rawConfig as PocketVaultConfig;
