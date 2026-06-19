"use client";

import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import { useEffect, useMemo, useState } from "react";
import { sentryNetConfig } from "@/lib/config";
import {
  aggregateVotes,
  buildDemoVotes,
  ConsensusReport,
  FeedDefinition,
  getConsumerPolicyState,
  ScenarioMode,
  shouldAllowConsumerAction,
  validateRiskConfig,
} from "@/lib/risk";

const severityLabel: Record<ConsensusReport["severity"], string> = {
  nominal: "Nominal",
  watch: "Watch",
  breach: "Breach",
};

export function RiskTerminal() {
  const { connection } = useConnection();
  const { publicKey, connected, connecting, disconnecting, wallet, wallets } =
    useWallet();
  const [slot, setSlot] = useState<number | null>(null);
  const [slotError, setSlotError] = useState<string | null>(null);
  const [scenario, setScenario] = useState<ScenarioMode>("nominal");
  const [selectedFeedId, setSelectedFeedId] = useState(
    sentryNetConfig.feeds[0]?.id ?? "",
  );
  const [stagedAction, setStagedAction] = useState<ActionState>({
    status: "idle",
    message: "Select a feed and stage an operator action.",
  });
  const [nowUnix] = useState(() => Math.floor(Date.now() / 1000));
  const feeds = sentryNetConfig.feeds satisfies FeedDefinition[];
  const configHealth = useMemo(
    () =>
      validateRiskConfig(
        sentryNetConfig.feeds,
        sentryNetConfig.operators,
        sentryNetConfig.quorum,
      ),
    [],
  );
  const votes = useMemo(
    () => buildDemoVotes(feeds, sentryNetConfig.operators, nowUnix, scenario),
    [feeds, nowUnix, scenario],
  );
  const reports = useMemo(
    () =>
      feeds.map((feed) =>
        aggregateVotes(feed, votes, sentryNetConfig.quorum, nowUnix),
      ),
    [feeds, nowUnix, votes],
  );
  const selectedFeed =
    feeds.find((feed) => feed.id === selectedFeedId) ?? feeds[0];
  const selectedReport =
    reports.find((report) => report.feedId === selectedFeed?.id) ?? reports[0];
  const activeBreaches = reports.filter(
    (report) => report.severity === "breach",
  ).length;
  const policyPauses = reports.filter(
    (report) => !shouldAllowConsumerAction(report),
  ).length;
  const deploymentReady =
    sentryNetConfig.deployment.riskOracleQuorumDeployed &&
    sentryNetConfig.deployment.feedsInitialized;
  const actionDisabled =
    !connected ||
    !deploymentReady ||
    !selectedReport ||
    stagedAction.status === "loading";

  useEffect(() => {
    let active = true;

    connection
      .getSlot("confirmed")
      .then((latestSlot) => {
        if (active) {
          setSlot(latestSlot);
          setSlotError(null);
        }
      })
      .catch(() => {
        if (active) {
          setSlot(null);
          setSlotError("RPC slot unavailable");
        }
      });

    return () => {
      active = false;
    };
  }, [connection]);

  return (
    <main className="shell">
      <header className="topbar">
        <div className="brand-lockup">
          <div className="mark" aria-hidden="true">
            <span />
          </div>
          <div>
            <p className="eyebrow">SentryNet</p>
            <h1>Restaked risk oracle</h1>
            <span className="subtitle">
              Devnet quorum prototype for liquidation, reserve, and market-risk feeds
            </span>
          </div>
        </div>
        <WalletMultiButton />
      </header>

      <section className="control-strip" aria-label="Simulation controls">
        <div>
          <p className="eyebrow">Mode</p>
          <div className="segmented-control">
            {scenarioOptions.map((option) => (
              <button
                className={scenario === option.value ? "active" : ""}
                key={option.value}
                onClick={() => {
                  setScenario(option.value);
                  setStagedAction({
                    status: "idle",
                    message: "Select a feed and stage an operator action.",
                  });
                }}
                type="button"
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
        <div className="deployment-note">
          <span>Prototype program</span>
          <strong>{sentryNetConfig.programs.riskOracleQuorum}</strong>
        </div>
      </section>

      <section className="status-grid" aria-label="Network status">
        <Metric label="Cluster" value={sentryNetConfig.cluster.name} />
        <Metric
          label="Confirmed slot"
          value={slot?.toLocaleString() ?? (slotError ? "Unavailable" : "...")}
          tone={slotError ? "warning" : "default"}
        />
        <Metric
          label="Wallet"
          value={walletStatusLabel(connected, connecting, disconnecting)}
        />
        <Metric label="Active breaches" value={activeBreaches.toString()} />
        <Metric label="Policy pauses" value={policyPauses.toString()} />
      </section>

      {slotError || !configHealth.ok ? (
        <section className="alert-band" role="status">
          {slotError ? <p>{slotError}. Check the configured devnet RPC.</p> : null}
          {configHealth.errors.map((error) => (
            <p key={error}>{error}</p>
          ))}
        </section>
      ) : null}

      <section className="workspace">
        <div className="feed-panel">
          <div className="section-heading">
            <p>Consensus feeds</p>
            <span>{reports.length} simulated reports</span>
          </div>
          <div className="feed-list">
            {reports.map((report) => {
              const feed = feeds.find((item) => item.id === report.feedId);
              if (!feed) {
                return null;
              }

              return (
                <button
                  className={`feed-row ${selectedFeed?.id === report.feedId ? "selected" : ""}`}
                  key={report.feedId}
                  onClick={() => {
                    setSelectedFeedId(report.feedId);
                    setStagedAction({
                      status: "idle",
                      message: "Select a feed and stage an operator action.",
                    });
                  }}
                  type="button"
                >
                  <div>
                    <p className="feed-id">{report.feedId}</p>
                    <h2>{feed.name}</h2>
                    <span>{feed.protocol}</span>
                  </div>
                  <div className="feed-metrics">
                    <Badge severity={report.severity} />
                    <strong>
                      {report.value}
                      <small>{feed.unit}</small>
                    </strong>
                    <span>
                      {report.votes.length}/{sentryNetConfig.quorum.requiredVotes} votes
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <aside className="console-panel">
          <div className="section-heading dark">
            <p>Operator quorum</p>
            <span>
              threshold {sentryNetConfig.quorum.requiredVotes}, stale after{" "}
              {sentryNetConfig.quorum.staleAfterSeconds}s
            </span>
          </div>
          <div className="console-log">
            {reports.map((report) => (
              <div className="log-line" key={report.feedId}>
                <span>
                  {getConsumerPolicyState(report).allowed
                    ? "Consensus reached"
                    : getConsumerPolicyState(report).reason}
                </span>
                <strong>{report.feedId}</strong>
              </div>
            ))}
          </div>
          <div className="wallet-card">
            <span>Admin wallet</span>
            <strong>{publicKey?.toBase58() ?? wallet?.adapter.name ?? "Not connected"}</strong>
            <small>
              {wallets.length} wallet adapters available on {sentryNetConfig.cluster.name}
            </small>
          </div>
          <div className="launch-gates" aria-label="Launch gates">
            <Gate
              label="Program deployed"
              passed={sentryNetConfig.deployment.riskOracleQuorumDeployed}
            />
            <Gate
              label="Feeds initialized"
              passed={sentryNetConfig.deployment.feedsInitialized}
            />
            <Gate
              label="Jito NCN migrated"
              passed={sentryNetConfig.deployment.jitoNcnIntegrated}
            />
          </div>
          <div className="operator-key-list" aria-label="Authorized operators">
            {sentryNetConfig.operators.map((operator) => (
              <div key={operator.id}>
                <span>{operator.label}</span>
                <code>{operator.publicKey}</code>
              </div>
            ))}
          </div>
          <div className="wallet-actions">
            <button
              disabled={actionDisabled}
              onClick={() =>
                stageOperatorAction(
                  "Manual report",
                  selectedReport.feedId,
                  setStagedAction,
                )
              }
              type="button"
            >
              Submit report
            </button>
            <button
              disabled={actionDisabled}
              onClick={() =>
                stageOperatorAction(
                  "Challenge record",
                  selectedReport.feedId,
                  setStagedAction,
                )
              }
              type="button"
            >
              Challenge
            </button>
          </div>
          <p className={`action-state ${stagedAction.status}`}>
            {getActionMessage({
              connected,
              deploymentReady,
              stagedAction,
            })}
          </p>
        </aside>
      </section>

      {selectedFeed && selectedReport ? (
        <section className="detail-grid" aria-label="Selected risk feed detail">
          <article className="detail-panel">
            <div className="section-heading">
              <p>{selectedFeed.name}</p>
              <Badge severity={selectedReport.severity} />
            </div>
            <div className="detail-body">
              <p>{selectedFeed.description}</p>
              <div className="threshold-grid">
                <Metric label="Warn threshold" value={`${selectedFeed.thresholds.warn} ${selectedFeed.unit}`} />
                <Metric label="Critical threshold" value={`${selectedFeed.thresholds.critical} ${selectedFeed.unit}`} />
                <Metric label="Last slot" value={selectedReport.slot ? selectedReport.slot.toLocaleString() : "No votes"} />
              </div>
              <div className="operator-table">
                <div className="operator-row header">
                  <span>Operator</span>
                  <span>Value</span>
                  <span>Observed</span>
                  <span>Evidence</span>
                </div>
                {selectedReport.votes.length > 0 ? (
                  selectedReport.votes.map((vote) => (
                    <div className="operator-row" key={vote.operatorId}>
                      <span>{operatorLabel(vote.operatorId)}</span>
                      <strong>
                        {vote.value} {selectedFeed.unit}
                      </strong>
                      <span>{nowUnix - vote.observedAtUnix}s ago</span>
                      <code>{vote.evidenceUri}</code>
                    </div>
                  ))
                ) : (
                  <div className="empty-state">
                    No operator reports are available for this feed in the current scenario.
                  </div>
                )}
              </div>
            </div>
          </article>

          <article className="consumer-panel">
            <div className="section-heading">
              <p>Consumer read</p>
              <span>{selectedFeed.consumer}</span>
            </div>
            <div className="consumer-body">
              <StatusStrip report={selectedReport} />
              <h3>{selectedFeed.policyAction}</h3>
              <p>{getConsumerPolicyState(selectedReport).reason}</p>
              <dl>
                <div>
                  <dt>Quorum</dt>
                  <dd>{selectedReport.quorumMet ? "Met" : "Missing"}</dd>
                </div>
                <div>
                  <dt>Freshness</dt>
                  <dd>{selectedReport.stale ? "Stale" : "Fresh"}</dd>
                </div>
                <div>
                  <dt>Challenge window</dt>
                  <dd>{sentryNetConfig.quorum.challengeWindowSeconds}s</dd>
                </div>
              </dl>
            </div>
          </article>
        </section>
      ) : null}

      <section className="policy-grid" aria-label="Consumer policy checks">
        {reports.map((report) => {
          const feed = feeds.find((item) => item.id === report.feedId);
          const policy = getConsumerPolicyState(report);

          return (
            <article className="policy-card" key={report.feedId}>
              <div>
                <p>{feed?.policyAction}</p>
                <h3>{policy.reason}</h3>
              </div>
              <span className={policy.allowed ? "policy-ok" : "policy-paused"}>
                {policy.label}
              </span>
            </article>
          );
        })}
      </section>
    </main>
  );
}

type ActionState = {
  status: "idle" | "loading" | "success" | "error";
  message: string;
};

const scenarioOptions: { label: string; value: ScenarioMode }[] = [
  { label: "Nominal", value: "nominal" },
  { label: "Breach", value: "breach" },
  { label: "Quorum gap", value: "quorum_gap" },
  { label: "Stale", value: "stale" },
  { label: "Empty", value: "empty" },
];

function Metric({
  label,
  value,
  tone = "default",
}: {
  label: string;
  value: string;
  tone?: "default" | "warning";
}) {
  return (
    <div className={`metric ${tone}`}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

function Badge({ severity }: { severity: ConsensusReport["severity"] }) {
  return <span className={`badge ${severity}`}>{severityLabel[severity]}</span>;
}

function StatusStrip({ report }: { report: ConsensusReport }) {
  const policy = getConsumerPolicyState(report);

  return (
    <div className={policy.allowed ? "status-strip ok" : "status-strip paused"}>
      <strong>{policy.label}</strong>
      <span>{report.feedId}</span>
    </div>
  );
}

function Gate({ label, passed }: { label: string; passed: boolean }) {
  return (
    <div className={passed ? "gate passed" : "gate blocked"}>
      <span>{passed ? "Ready" : "Blocked"}</span>
      <strong>{label}</strong>
    </div>
  );
}

function operatorLabel(operatorId: string) {
  return (
    sentryNetConfig.operators.find((operator) => operator.id === operatorId)
      ?.label ?? operatorId
  );
}

function walletStatusLabel(
  connected: boolean,
  connecting: boolean,
  disconnecting: boolean,
) {
  if (connected) {
    return "Connected";
  }

  if (connecting) {
    return "Connecting";
  }

  if (disconnecting) {
    return "Disconnecting";
  }

  return "Disconnected";
}

function getActionMessage({
  connected,
  deploymentReady,
  stagedAction,
}: {
  connected: boolean;
  deploymentReady: boolean;
  stagedAction: ActionState;
}) {
  if (!connected) {
    return "Connect a devnet wallet to submit operator/admin actions.";
  }

  if (!deploymentReady) {
    return "Program deployment and feed initialization are required before reports can be signed.";
  }

  return stagedAction.message;
}

function stageOperatorAction(
  action: string,
  feedId: string,
  setStagedAction: (state: ActionState) => void,
) {
  setStagedAction({
    status: "loading",
    message: `${action} preparing for ${feedId}.`,
  });

  window.setTimeout(() => {
    setStagedAction({
      status: "success",
      message: `${action} staged for ${feedId}. Sign and submit wiring is pending devnet deployment.`,
    });
  }, 450);
}
