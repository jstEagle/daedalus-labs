import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { assert } from "chai";

describe("blink_intent_router", () => {
  anchor.setProvider(anchor.AnchorProvider.env());
  const program = anchor.workspace.BlinkIntentRouter as Program;

  it("initializes config, commits a route, and rejects unsafe commitments", async () => {
    const provider = anchor.getProvider();
    const admin = provider.publicKey!;
    const [config] = anchor.web3.PublicKey.findProgramAddressSync([Buffer.from("config")], program.programId);
    const routeHash = new Array(32).fill(7);
    const [routeCommitment] = anchor.web3.PublicKey.findProgramAddressSync(
      [Buffer.from("route"), admin.toBuffer(), Buffer.from(routeHash)],
      program.programId,
    );

    await program.methods
      .initializeConfig(admin, 12, 5000)
      .accounts({ config, payer: admin, systemProgram: anchor.web3.SystemProgram.programId })
      .rpc();

    await program.methods
      .commitRoute(routeHash, 12, new anchor.BN(Math.floor(Date.now() / 1000) + 600), new anchor.BN(1_000_000))
      .accounts({
        user: admin,
        routeCommitment,
        creator: admin,
        systemProgram: anchor.web3.SystemProgram.programId,
      })
      .rpc();

    const account = await program.account.routeCommitment.fetch(routeCommitment);
    assert.strictEqual(account.feeBps, 12);
    assert.strictEqual(account.user.toBase58(), admin.toBase58());

    const expiredRouteHash = new Array(32).fill(8);
    const [expiredRouteCommitment] = anchor.web3.PublicKey.findProgramAddressSync(
      [Buffer.from("route"), admin.toBuffer(), Buffer.from(expiredRouteHash)],
      program.programId,
    );

    try {
      await program.methods
        .commitRoute(expiredRouteHash, 12, new anchor.BN(Math.floor(Date.now() / 1000) - 60), new anchor.BN(1_000_000))
        .accounts({
          user: admin,
          routeCommitment: expiredRouteCommitment,
          creator: admin,
          systemProgram: anchor.web3.SystemProgram.programId,
        })
        .rpc();
      assert.fail("expired route should have been rejected");
    } catch (error) {
      assert.include(String(error), "QuoteExpired");
    }

    const zeroAmountRouteHash = new Array(32).fill(9);
    const [zeroAmountRouteCommitment] = anchor.web3.PublicKey.findProgramAddressSync(
      [Buffer.from("route"), admin.toBuffer(), Buffer.from(zeroAmountRouteHash)],
      program.programId,
    );

    try {
      await program.methods
        .commitRoute(zeroAmountRouteHash, 12, new anchor.BN(Math.floor(Date.now() / 1000) + 600), new anchor.BN(0))
        .accounts({
          user: admin,
          routeCommitment: zeroAmountRouteCommitment,
          creator: admin,
          systemProgram: anchor.web3.SystemProgram.programId,
        })
        .rpc();
      assert.fail("zero amount route should have been rejected");
    } catch (error) {
      assert.include(String(error), "InvalidAmount");
    }
  });
});
