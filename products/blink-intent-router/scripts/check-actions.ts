import { Transaction } from "@solana/web3.js";

const baseUrl = process.argv[2] ?? "http://localhost:3000";
const actionUrl = `${baseUrl}/api/actions/intent?intentType=swap&inputToken=SOL&outputToken=USDC&amount=1&slippageBps=50&expiryMinutes=10&creator=research-desk&allowedVenues=mock-rfq,jupiter-adapter`;

const metadata = await fetch(actionUrl).then((response) => response.json());
if (metadata.type !== "action" || !metadata.title || !metadata.label) {
  throw new Error(`Invalid action metadata: ${JSON.stringify(metadata)}`);
}

const post = await fetch(actionUrl, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ account: "H3fKT2uEc3KUhBT2bjQfvyZLWHeNNwJFMCY6Qo8F6kxK", simulate: true }),
}).then((response) => response.json());

if (!post.transaction) {
  throw new Error(`Missing transaction in POST response: ${JSON.stringify(post)}`);
}

if (!post.simulation) {
  throw new Error(`Missing preflight simulation in POST response: ${JSON.stringify(post)}`);
}

const transaction = Transaction.from(Buffer.from(post.transaction, "base64"));
console.log(JSON.stringify({
  ok: true,
  title: metadata.title,
  instructionCount: transaction.instructions.length,
  preflightStatus: post.simulation.status,
  preflightBlocker: post.simulation.blocker ?? null,
  message: post.message,
}, null, 2));
