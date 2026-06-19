import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { assert } from "chai";

describe("micro_vaults", () => {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);
  const program = anchor.workspace.MicroVaults as Program;

  it("initializes, creates a goal, queues, settles, and withdraws", async () => {
    const authority = provider.wallet.publicKey;
    const title = `Emergency ${Date.now()}`;
    const receiptHash = Array(32).fill(7);
    const [pool] = anchor.web3.PublicKey.findProgramAddressSync(
      [Buffer.from("pool"), authority.toBuffer()],
      program.programId
    );
    const [goal] = anchor.web3.PublicKey.findProgramAddressSync(
      [Buffer.from("goal"), pool.toBuffer(), authority.toBuffer(), Buffer.from(receiptHash)],
      program.programId
    );

    await program.methods.initializePool(15).accounts({ pool, authority }).rpc();
    await program.methods
      .createGoal(title, new anchor.BN(1_000_000_000), receiptHash)
      .accounts({ pool, goal, owner: authority })
      .rpc();
    await program.methods.queueDeposit(new anchor.BN(50_000_000)).accounts({ pool, goal, owner: authority }).rpc();
    await program.methods.settleBatch().accounts({ pool, goal, authority }).rpc();
    await program.methods.withdraw(new anchor.BN(10_000_000)).accounts({ pool, goal, owner: authority }).rpc();

    const goalAccount = await program.account.goal.fetch(goal);
    const poolAccount = await program.account.vaultPool.fetch(pool);
    assert.equal(goalAccount.depositedLamports.toNumber(), 40_000_000);
    assert.equal(goalAccount.pendingDepositLamports.toNumber(), 0);
    assert.equal(poolAccount.totalDepositedLamports.toNumber(), 40_000_000);
    assert.equal(poolAccount.pendingBatchLamports.toNumber(), 0);
  });
});
