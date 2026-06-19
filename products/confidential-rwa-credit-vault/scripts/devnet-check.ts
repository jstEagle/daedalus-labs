import { Connection, LAMPORTS_PER_SOL, PublicKey } from "@solana/web3.js";
import { TOKEN_2022_PROGRAM_ID } from "@solana/spl-token";
import { vaultConfig } from "../config/vault.config";
import { token2022MintPlan } from "../contracts/prototype/rwaVault";

const connection = new Connection(vaultConfig.network.rpcUrl, vaultConfig.network.commitment);

const slot = await connection.getSlot();
const token2022Account = await connection.getAccountInfo(TOKEN_2022_PROGRAM_ID);

console.log(`cluster=${vaultConfig.network.cluster}`);
console.log(`rpcUrl=${vaultConfig.network.rpcUrl}`);
console.log(`slot=${slot}`);
console.log(`token2022Program=${TOKEN_2022_PROGRAM_ID.toBase58()}`);
console.log(`token2022Executable=${token2022Account?.executable ?? false}`);
console.log(`rwaVaultProgram=${vaultConfig.addresses.rwaVaultProgram}`);
const vaultProgramAccount = await connection.getAccountInfo(new PublicKey(vaultConfig.addresses.rwaVaultProgram));
console.log(`rwaVaultProgramExecutable=${vaultProgramAccount?.executable ?? false}`);
console.log("mintPlan=");
console.log(JSON.stringify(token2022MintPlan(vaultConfig), null, 2));

const payer = process.env.SOLANA_PAYER_PUBKEY;
if (payer) {
  const balance = await connection.getBalance(new PublicKey(payer));
  console.log(`payer=${payer}`);
  console.log(`payerBalanceSol=${balance / LAMPORTS_PER_SOL}`);
} else {
  console.log("payer=unset");
}
