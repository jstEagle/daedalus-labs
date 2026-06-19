import { PublicKey } from "@solana/web3.js";
import { createHash } from "node:crypto";
import type { FeedDefinition, OperatorDefinition, QuorumConfig } from "./risk";

export type FeedInitializationPlan = {
  feedId: string;
  feedIdBytesHex: string;
  feedPda: string;
  reportPda: string;
  requiredVotes: number;
  staleAfterSeconds: number;
  warnThreshold: number;
  criticalThreshold: number;
  operatorAuthorities: string[];
};

export type InitializationPlan = {
  cluster: string;
  programId: string;
  feeds: FeedInitializationPlan[];
};

export function encodeFeedId(feedId: string): Uint8Array {
  return createHash("sha256").update(`sentrynet:${feedId}`).digest();
}

export function feedIdHex(feedId: string): string {
  return Buffer.from(encodeFeedId(feedId)).toString("hex");
}

export function deriveFeedPda(programId: string, feedId: string): PublicKey {
  const [feedPda] = PublicKey.findProgramAddressSync(
    [Buffer.from("feed"), encodeFeedId(feedId)],
    new PublicKey(programId),
  );
  return feedPda;
}

export function deriveReportPda(programId: string, feedPda: PublicKey): PublicKey {
  const [reportPda] = PublicKey.findProgramAddressSync(
    [Buffer.from("report"), feedPda.toBuffer()],
    new PublicKey(programId),
  );
  return reportPda;
}

export function buildInitializationPlan({
  cluster,
  feeds,
  operators,
  programId,
  quorum,
}: {
  cluster: string;
  feeds: FeedDefinition[];
  operators: OperatorDefinition[];
  programId: string;
  quorum: QuorumConfig;
}): InitializationPlan {
  return {
    cluster,
    programId,
    feeds: feeds.map((feed) => {
      const feedPda = deriveFeedPda(programId, feed.id);
      const reportPda = deriveReportPda(programId, feedPda);

      return {
        feedId: feed.id,
        feedIdBytesHex: feedIdHex(feed.id),
        feedPda: feedPda.toBase58(),
        reportPda: reportPda.toBase58(),
        requiredVotes: quorum.requiredVotes,
        staleAfterSeconds: quorum.staleAfterSeconds,
        warnThreshold: feed.thresholds.warn,
        criticalThreshold: feed.thresholds.critical,
        operatorAuthorities: operators.map((operator) => operator.publicKey),
      };
    }),
  };
}
