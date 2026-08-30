"use client";

import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";
import gsap from "gsap";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  CircuitBoard,
  Clock3,
  DatabaseZap,
  FileTerminal,
  GitBranch,
  Landmark,
  LockKeyhole,
  Play,
  Radar,
  RadioTower,
  ShieldCheck,
  Signal,
  SlidersHorizontal,
  Terminal,
  Wallet,
  XCircle,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Panel, PanelHeader, PanelTitle } from "@/components/ui/panel";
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
import { cn } from "@/lib/utils";

const navItems = [
  { id: "overview", label: "Overview" },
  { id: "terminal", label: "Terminal" },
  { id: "operators", label: "Operators" },
  { id: "consumers", label: "Consumers" },
  { id: "simulator", label: "Simulator" },
  { id: "status", label: "Status" },
];

const scenarioOptions: {
  label: string;
  value: ScenarioMode;
  description: string;
}[] = [
  {
    label: "Nominal",
    value: "nominal",
    description: "Fresh quorum and no blocking risk threshold.",
  },
  {
    label: "Breach",
    value: "breach",
    description: "Every feed crosses the configured critical threshold.",
  },
  {
    label: "Quorum gap",
    value: "quorum_gap",
    description: "Operators are missing and consumers must pause.",
  },
  {
    label: "Stale",
    value: "stale",
    description: "Reports exceed the freshness window.",
  },
  {
    label: "Empty",
    value: "empty",
    description: "No operator reports are available.",
  },
  {
    label: "Evidence check",
    value: "invalid_evidence",
    description: "Invalid signer/evidence is rejected before aggregation.",
  },
];

const severityTone: Record<ConsensusReport["severity"], "success" | "warning" | "danger"> = {
  nominal: "success",
  watch: "warning",
  breach: "danger",
};

const severityLabel: Record<ConsensusReport["severity"], string> = {
  nominal: "Nominal",
  watch: "Watch",
  breach: "Breach",
};

export function SentryNetProductApp() {
  const rootRef = useRef<HTMLDivElement>(null);
  const feedPulseRef = useRef<HTMLDivElement>(null);
  const { connection } = useConnection();
  const { publicKey, connected, connecting, disconnecting, wallet, wallets } =
    useWallet();
  const [slot, setSlot] = useState<number | null>(null);
  const [slotError, setSlotError] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState("overview");
  const [scenario, setScenario] = useState<ScenarioMode>("nominal");
  const [selectedFeedId, setSelectedFeedId] = useState(
    sentryNetConfig.feeds[0]?.id ?? "",
  );
  const [actionState, setActionState] = useState<ActionState>({
    status: "idle",
    message: "Connect a devnet wallet and complete launch gates before signing.",
  });
  const [hydrated, setHydrated] = useState(false);
  const [nowUnix, setNowUnix] = useState(1_820_000_000);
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
        aggregateVotes(
          feed,
          votes,
          sentryNetConfig.quorum,
          nowUnix,
          sentryNetConfig.operators,
        ),
      ),
    [feeds, nowUnix, votes],
  );

  const selectedFeed =
    feeds.find((feed) => feed.id === selectedFeedId) ?? feeds[0];
  const selectedReport =
    reports.find((report) => report.feedId === selectedFeed?.id) ?? reports[0];
  const deploymentReady =
    sentryNetConfig.deployment.riskOracleQuorumDeployed &&
    sentryNetConfig.deployment.feedsInitialized;
  const rejectedVotes = reports.reduce(
    (total, report) => total + report.rejectedVotes.length,
    0,
  );
  const policyPauses = reports.filter(
    (report) => !shouldAllowConsumerAction(report),
  ).length;
  const activeBreaches = reports.filter(
    (report) => report.severity === "breach",
  ).length;
  const quorumReady = reports.filter((report) => report.quorumMet).length;
  useEffect(() => {
    setHydrated(true);
    setNowUnix(Math.floor(Date.now() / 1000));
  }, []);

  useEffect(() => {
    const context = gsap.context(() => {
      gsap.fromTo(
        ".hero-copy-enter",
        { y: 18, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.75, ease: "power3.out", stagger: 0.08 },
      );
      gsap.fromTo(
        ".radar-ring",
        { scale: 0.94, opacity: 0.45 },
        {
          scale: 1.04,
          opacity: 0.95,
          duration: 2.8,
          ease: "sine.inOut",
          repeat: -1,
          yoyo: true,
          stagger: 0.18,
        },
      );
    }, rootRef);

    return () => context.revert();
  }, []);

  useEffect(() => {
    if (!feedPulseRef.current) {
      return;
    }

    gsap.fromTo(
      feedPulseRef.current.querySelectorAll("[data-feed-row]"),
      { x: -8, opacity: 0.72 },
      { x: 0, opacity: 1, duration: 0.38, ease: "power2.out", stagger: 0.04 },
    );
  }, [scenario, selectedFeedId]);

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

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];

        if (visible?.target.id) {
          setActiveSection(visible.target.id);
        }
      },
      { rootMargin: "-18% 0px -65% 0px", threshold: [0.1, 0.35, 0.6] },
    );

    for (const item of navItems) {
      const section = document.getElementById(item.id);
      if (section) {
        observer.observe(section);
      }
    }

    return () => observer.disconnect();
  }, []);

  function scrollToSection(id: string) {
    setActiveSection(id);
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
  }

  function stageAction(action: "Submit report" | "Challenge report") {
    if (!connected) {
      setActionState({
        status: "error",
        message: "Wallet disconnected. Connect a devnet wallet first.",
      });
      return;
    }

    if (!deploymentReady) {
      setActionState({
        status: "error",
        message:
          "Program deployment and feed initialization are still launch blockers.",
      });
      return;
    }

    setActionState({
      status: "loading",
      message: `${action} is preparing for ${selectedReport.feedId}.`,
    });

    window.setTimeout(() => {
      setActionState({
        status: "success",
        message: `${action} staged for ${selectedReport.feedId}. Sign/send wiring waits on devnet deployment.`,
      });
    }, 520);
  }

  return (
    <div ref={rootRef} className="min-h-screen bg-[#0a1314] text-[#e6f1ef]">
      <header className="sticky top-0 z-50 border-b border-[#1b2b2d]/80 bg-[#0a1314]/92 backdrop-blur-xl">
        <div className="mx-auto flex w-[min(1440px,calc(100vw-28px))] items-center justify-between gap-4 py-3">
          <button
            className="flex items-center gap-3 text-left"
            onClick={() => scrollToSection("overview")}
            type="button"
          >
            <SentryMark className="size-10" />
            <div className="hidden sm:block">
              <p className="text-[13px] font-bold uppercase tracking-[0.22em] text-[#35d0ba]">
                SentryNet
              </p>
              <p className="text-[15px] font-bold bg-gradient-to-r from-white to-[#9fe7dc] bg-clip-text text-transparent">Restaked Risk Oracle</p>
            </div>
          </button>
          <nav className="hidden items-center gap-1 rounded-[6px] border border-[#1b2b2d] bg-[#0d1719] p-1 lg:flex">
            {navItems.map((item) => (
              <button
                className={cn(
                  "rounded-[6px] px-3 py-2 text-[13px] font-bold text-[#8aa3a1] transition-colors hover:text-[#e6f1ef]",
                  activeSection === item.id &&
                    "bg-[#35d0ba]/15 text-[#9fe7dc] shadow-[0_0_0_1px_rgba(53,208,186,0.3),0_8px_22px_-14px_rgba(53,208,186,0.9)]",
                )}
                key={item.id}
                onClick={() => scrollToSection(item.id)}
                type="button"
              >
                {item.label}
              </button>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <Button
              className="hidden md:inline-flex"
              onClick={() => scrollToSection("terminal")}
              size="sm"
              variant="outline"
              type="button"
            >
              <Terminal className="size-4" />
              Open terminal
            </Button>
            <WalletMultiButton />
          </div>
        </div>
      </header>

      <main>
        <section
          className="relative mx-auto grid min-h-[88vh] w-[min(1440px,calc(100vw-28px))] grid-cols-1 items-center gap-10 py-10 lg:grid-cols-[0.95fr_1.05fr]"
          id="overview"
        >
          <div className="hero-copy-enter">
            <Badge tone="info">Solana devnet launch candidate</Badge>
            <h1 className="mt-5 max-w-4xl text-[42px] font-black leading-[1.02] text-[#eef7f5] sm:text-[58px] xl:text-[68px]">
              A risk oracle network protocols can actually route through.
            </h1>
            <p className="mt-5 max-w-2xl text-[17px] leading-7 text-[#93a7a8]">
              SentryNet turns liquidation congestion, reserve freshness,
              market divergence, and bad-debt pressure into composable onchain
              policy signals. The local app lets reviewers inspect the full
              launch surface without pretending devnet is live.
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Button onClick={() => scrollToSection("terminal")} size="lg">
                Inspect live surface
                <ArrowRight className="size-4" />
              </Button>
              <Button
                onClick={() => scrollToSection("status")}
                size="lg"
                type="button"
                variant="outline"
              >
                Review launch gates
              </Button>
            </div>
            <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <HeroMetric label="Feeds" value={reports.length.toString()} />
              <HeroMetric label="Operators" value={sentryNetConfig.operators.length.toString()} />
              <HeroMetric label="Quorum" value={`${sentryNetConfig.quorum.requiredVotes}/${sentryNetConfig.operators.length}`} />
              <HeroMetric label="Cluster" value={sentryNetConfig.cluster.name} />
            </div>
          </div>

          <HeroRiskMap
            activeBreaches={activeBreaches}
            policyPauses={policyPauses}
            quorumReady={quorumReady}
            rejectedVotes={rejectedVotes}
            reports={reports}
          />
        </section>

        <section className="border-y border-[#1b2b2d] bg-[#0d1719]" id="terminal">
          <SectionShell
            kicker="Risk terminal"
            title="Consensus, severity, policy, and evidence in one operator-grade screen."
            action={
              <ScenarioTabs scenario={scenario} setScenario={setScenario} />
            }
          >
            <div className="grid gap-4 xl:grid-cols-[1.15fr_0.85fr]">
              <Panel className="overflow-hidden">
                <PanelHeader>
                  <div>
                    <PanelTitle>Configured feeds</PanelTitle>
                    <p className="mt-1 text-sm text-[#8aa3a1]">
                      Scenario changes animate through the same aggregation
                      path used by tests and simulator scripts.
                    </p>
                  </div>
                  <Badge tone={configHealth.ok ? "success" : "danger"}>
                    {configHealth.ok ? "Config valid" : "Config blocked"}
                  </Badge>
                </PanelHeader>
                <div ref={feedPulseRef} className="divide-y divide-[#1b2b2d]">
                  {reports.map((report) => {
                    const feed = feeds.find((item) => item.id === report.feedId);
                    if (!feed) {
                      return null;
                    }

                    return (
                      <button
                        className={cn(
                          "grid w-full gap-4 px-4 py-4 text-left transition-colors hover:bg-[#0a1314] lg:grid-cols-[1fr_auto]",
                          selectedFeedId === report.feedId &&
                            "bg-[#0f2a29] shadow-[inset_4px_0_0_#35D0BA]",
                        )}
                        data-feed-row
                        key={report.feedId}
                        onClick={() => {
                          setSelectedFeedId(report.feedId);
                          setActionState({
                            status: "idle",
                            message:
                              "Connect a devnet wallet and complete launch gates before signing.",
                          });
                        }}
                        type="button"
                      >
                        <div>
                          <p className="font-mono text-xs font-bold uppercase text-[#8aa3a1]">
                            {report.feedId}
                          </p>
                          <h3 className="mt-1 text-[19px] font-bold">
                            {feed.name}
                          </h3>
                          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#8aa3a1]">
                            {feed.description}
                          </p>
                        </div>
                        <div className="grid grid-cols-3 gap-3 lg:min-w-[310px]">
                          <FeedStat
                            label="Value"
                            value={`${report.value} ${feed.unit}`}
                          />
                          <FeedStat
                            label="Votes"
                            value={`${report.votes.length}/${sentryNetConfig.quorum.requiredVotes}`}
                          />
                          <div className="flex items-center justify-end">
                            <Badge tone={severityTone[report.severity]}>
                              {severityLabel[report.severity]}
                            </Badge>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </Panel>

              <div className="grid gap-4">
                <StatusConsole
                  activeBreaches={activeBreaches}
                  connected={connected}
                  connecting={connecting}
                  disconnecting={disconnecting}
                  policyPauses={policyPauses}
                  rejectedVotes={rejectedVotes}
                  slot={slot}
                  slotError={slotError}
                  walletName={wallet?.adapter.name}
                />
                {selectedFeed && selectedReport ? (
                  <SelectedFeedDetail
                    actionState={actionState}
                    connected={connected}
                    deploymentReady={deploymentReady}
                    feed={selectedFeed}
                    publicKey={publicKey?.toBase58() ?? null}
                    report={selectedReport}
                    stageAction={stageAction}
                    walletsAvailable={hydrated ? wallets.length : 0}
                  />
                ) : null}
              </div>
            </div>
          </SectionShell>
        </section>

        <SectionShell
          id="operators"
          kicker="Operator quorum"
          title="A concrete operator workflow for reports, evidence, rejection, and launch gates."
        >
          <div className="grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
            <Panel>
              <PanelHeader>
                <div>
                  <PanelTitle>Launch gates</PanelTitle>
                  <p className="mt-1 text-sm text-[#8aa3a1]">
                    Wallet actions stay disabled until these become true in
                    checked-in non-secret config.
                  </p>
                </div>
                <LockKeyhole className="size-5 text-[#35d0ba]" />
              </PanelHeader>
              <div className="grid gap-3 p-4">
                <Gate
                  label="Program deployed"
                  passed={sentryNetConfig.deployment.riskOracleQuorumDeployed}
                  detail={sentryNetConfig.programs.riskOracleQuorum}
                />
                <Gate
                  label="Feeds initialized"
                  passed={sentryNetConfig.deployment.feedsInitialized}
                  detail={`${feeds.length} feed PDAs planned`}
                />
                <Gate
                  label="Jito NCN integrated"
                  passed={sentryNetConfig.deployment.jitoNcnIntegrated}
                  detail="Stake weighting, rewards, and slashing pending"
                />
              </div>
            </Panel>

            <Panel className="overflow-hidden">
              <PanelHeader>
                <div>
                  <PanelTitle>Authorized operator set</PanelTitle>
                  <p className="mt-1 text-sm text-[#8aa3a1]">
                    Equal-weight prototype signers mapped to the future NCN
                    operator registry.
                  </p>
                </div>
                <Badge tone={rejectedVotes > 0 ? "warning" : "success"}>
                  {rejectedVotes > 0 ? `${rejectedVotes} rejected` : "Clean evidence"}
                </Badge>
              </PanelHeader>
              <div className="divide-y divide-[#1b2b2d]">
                {sentryNetConfig.operators.map((operator, index) => (
                  <div
                    className="grid gap-3 px-4 py-4 md:grid-cols-[1fr_1.6fr_auto]"
                    key={operator.id}
                  >
                    <div className="flex items-center gap-3">
                      <div className="grid size-10 place-items-center rounded-[6px] bg-[#11525c] text-white">
                        {index + 1}
                      </div>
                      <div>
                        <p className="font-bold">{operator.label}</p>
                        <p className="text-xs uppercase text-[#8aa3a1]">
                          weight {operator.weight}
                        </p>
                      </div>
                    </div>
                    <code className="break-all rounded-[4px] bg-[#0a1314] px-2 py-1 font-mono text-xs text-[#35d0ba]">
                      {operator.publicKey}
                    </code>
                    <Badge tone="success">authorized</Badge>
                  </div>
                ))}
              </div>
            </Panel>
          </div>
        </SectionShell>

        <section className="bg-[#0B1719] text-[#E8F7F4]" id="consumers">
          <SectionShell
            dark
            kicker="Consumer integration"
            title="Protocol teams see exactly what the feed lets them do next."
          >
            <div className="grid gap-4 lg:grid-cols-3">
              {reports.map((report) => {
                const feed = feeds.find((item) => item.id === report.feedId);
                const policy = getConsumerPolicyState(report);

                return (
                  <div
                    className="rounded-[6px] border border-[#203436] bg-[#102326] p-5"
                    key={report.feedId}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <p className="font-mono text-xs font-bold uppercase text-[#8DB9B3]">
                          {feed?.consumer}
                        </p>
                        <h3 className="mt-2 text-xl font-bold">
                          {feed?.policyAction}
                        </h3>
                      </div>
                      {policy.allowed ? (
                        <CheckCircle2 className="size-5 text-[#35D0BA]" />
                      ) : (
                        <XCircle className="size-5 text-[#F87171]" />
                      )}
                    </div>
                    <p className="mt-4 min-h-[56px] text-sm leading-6 text-[#A9C5C2]">
                      {policy.reason}
                    </p>
                    <div className="mt-5 grid grid-cols-3 gap-2">
                      <DarkMiniStat
                        label="Quorum"
                        value={report.quorumMet ? "Met" : "Missing"}
                      />
                      <DarkMiniStat
                        label="Fresh"
                        value={report.stale ? "No" : "Yes"}
                      />
                      <DarkMiniStat label="Severity" value={report.severity} />
                    </div>
                    <pre className="mt-5 overflow-x-auto rounded-[4px] border border-[#203436] bg-[#071113] p-3 text-xs leading-5 text-[#CDEBE6]">
{`assert_policy_read({
  feed: "${report.feedId}",
  action: "${feed?.policyAction}",
})`}
                    </pre>
                  </div>
                );
              })}
            </div>
          </SectionShell>
        </section>

        <SectionShell
          id="simulator"
          kicker="Scenario simulator"
          title="Review every launch-critical state locally, without live deployment."
        >
          <div className="grid gap-4 lg:grid-cols-[0.78fr_1.22fr]">
            <Panel>
              <PanelHeader>
                <div>
                  <PanelTitle>Runbook presets</PanelTitle>
                  <p className="mt-1 text-sm text-[#8aa3a1]">
                    Choose a failure mode and inspect feed, operator, and
                    consumer changes.
                  </p>
                </div>
                <SlidersHorizontal className="size-5 text-[#35d0ba]" />
              </PanelHeader>
              <div className="grid gap-2 p-4">
                {scenarioOptions.map((option) => (
                  <button
                    className={cn(
                      "rounded-[6px] border border-[#1b2b2d] bg-[#0d1719] p-3 text-left transition-colors hover:border-[#35D0BA] hover:bg-[#0a1314]",
                      scenario === option.value &&
                        "border-[#35D0BA] bg-[#0f2a29]",
                    )}
                    key={option.value}
                    onClick={() => setScenario(option.value)}
                    type="button"
                  >
                    <p className="font-bold">{option.label}</p>
                    <p className="mt-1 text-sm leading-5 text-[#8aa3a1]">
                      {option.description}
                    </p>
                  </button>
                ))}
              </div>
            </Panel>

            <Panel className="overflow-hidden">
              <PanelHeader>
                <div>
                  <PanelTitle>Operator event stream</PanelTitle>
                  <p className="mt-1 text-sm text-[#8aa3a1]">
                    Simulated reports include empty, loading, error, success,
                    stale, breach, and rejected-evidence paths.
                  </p>
                </div>
                <Button
                  onClick={() => setScenario("nominal")}
                  size="sm"
                  type="button"
                  variant="outline"
                >
                  <Play className="size-4" />
                  Reset
                </Button>
              </PanelHeader>
              <div className="grid gap-3 p-4">
                {selectedReport?.votes.length ? (
                  selectedReport.votes.map((vote) => (
                    <div
                      className="grid gap-3 rounded-[6px] border border-[#1b2b2d] bg-[#0d1719] p-3 md:grid-cols-[1fr_auto]"
                      key={vote.operatorId}
                    >
                      <div>
                        <p className="font-bold">
                          {operatorLabel(vote.operatorId)}
                        </p>
                        <p className="mt-1 text-sm text-[#8aa3a1]">
                          Observed {nowUnix - vote.observedAtUnix}s ago at slot{" "}
                          {vote.slot.toLocaleString()}
                        </p>
                        <code className="mt-2 block break-all font-mono text-xs text-[#35d0ba]">
                          {vote.evidenceUri}
                        </code>
                      </div>
                      <Badge tone="success">
                        {vote.value} {selectedFeed?.unit}
                      </Badge>
                    </div>
                  ))
                ) : (
                  <StateNotice
                    icon={<DatabaseZap className="size-5" />}
                    title="No reports in this scenario"
                    body="Consumers remain paused until enough fresh operator votes arrive."
                    tone="warning"
                  />
                )}

                {selectedReport?.rejectedVotes.length ? (
                  <StateNotice
                    icon={<AlertTriangle className="size-5" />}
                    title={`${selectedReport.rejectedVotes.length} rejected evidence checks`}
                    body={selectedReport.rejectedVotes
                      .map((item) => `${item.vote.operatorId}: ${item.reason}`)
                      .join(" ")}
                    tone="danger"
                  />
                ) : null}
              </div>
            </Panel>
          </div>
        </SectionShell>

        <section className="border-t border-[#1b2b2d] bg-[#0d1719]" id="status">
          <SectionShell
            kicker="Deployment and docs"
            title="Launch evidence is explicit. Prototype claims stay separate from devnet proof."
          >
            <div className="grid gap-4 xl:grid-cols-[1fr_1fr]">
              <Panel>
                <PanelHeader>
                  <div>
                    <PanelTitle>Status detail</PanelTitle>
                    <p className="mt-1 text-sm text-[#8aa3a1]">
                      Addresses below are configured metadata, not proof of
                      deployment.
                    </p>
                  </div>
                  <Badge tone="warning">Not live</Badge>
                </PanelHeader>
                <div className="grid gap-3 p-4">
                  <StatusRow
                    icon={<CircuitBoard className="size-4" />}
                    label="Risk oracle program"
                    value={sentryNetConfig.programs.riskOracleQuorum}
                  />
                  <StatusRow
                    icon={<Landmark className="size-4" />}
                    label="Policy consumer mock"
                    value={sentryNetConfig.programs.policyConsumerMock}
                  />
                  <StatusRow
                    icon={<RadioTower className="size-4" />}
                    label="RPC"
                    value={sentryNetConfig.cluster.rpcUrl}
                  />
                  <StatusRow
                    icon={<Clock3 className="size-4" />}
                    label="Stale threshold"
                    value={`${sentryNetConfig.quorum.staleAfterSeconds}s`}
                  />
                </div>
              </Panel>

              <Panel>
                <PanelHeader>
                  <div>
                    <PanelTitle>Runbook path</PanelTitle>
                    <p className="mt-1 text-sm text-[#8aa3a1]">
                      Local commands are represented in-product so reviewers can
                      audit the workflow before deploy.
                    </p>
                  </div>
                  <BookOpen className="size-5 text-[#35d0ba]" />
                </PanelHeader>
                <div className="grid gap-3 p-4">
                  {[
                    "pnpm lint && pnpm typecheck && pnpm test",
                    "pnpm simulate invalid_evidence",
                    "pnpm build && pnpm test:e2e",
                    "cd contracts && cargo test && anchor build",
                    "SENTRYNET_DEPLOYER_KEYPAIR=... pnpm deploy:devnet",
                  ].map((command, index) => (
                    <div
                      className="flex items-start gap-3 rounded-[6px] bg-[#0a1314] p-3"
                      key={command}
                    >
                      <div className="grid size-7 shrink-0 place-items-center rounded-[4px] bg-[#11525c] text-xs font-bold text-white">
                        {index + 1}
                      </div>
                      <code className="break-all font-mono text-sm text-[#35d0ba]">
                        {command}
                      </code>
                    </div>
                  ))}
                </div>
              </Panel>
            </div>
          </SectionShell>
        </section>
      </main>
    </div>
  );
}

type ActionState = {
  status: "idle" | "loading" | "success" | "error";
  message: string;
};

function SectionShell({
  action,
  children,
  dark = false,
  id,
  kicker,
  title,
}: {
  action?: React.ReactNode;
  children: React.ReactNode;
  dark?: boolean;
  id?: string;
  kicker: string;
  title: string;
}) {
  return (
    <section
      className="mx-auto w-[min(1440px,calc(100vw-28px))] py-14"
      id={id}
    >
      <div className="mb-7 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p
            className={cn(
              "text-[13px] font-bold uppercase",
              dark ? "text-[#35D0BA]" : "text-[#8aa3a1]",
            )}
          >
            {kicker}
          </p>
          <h2
            className={cn(
              "mt-2 max-w-4xl text-[30px] font-black leading-tight md:text-[40px]",
              dark ? "text-white" : "text-[#e6f1ef]",
            )}
          >
            {title}
          </h2>
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function SentryMark({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "relative grid place-items-center rounded-[6px] border-2 border-[#1c6e74] bg-[#0d1719]",
        className,
      )}
    >
      <ShieldCheck className="size-5 text-[#35d0ba]" />
      <span className="absolute right-1 top-1 size-2 rounded-full bg-[#35D0BA]" />
    </div>
  );
}

function HeroRiskMap({
  activeBreaches,
  policyPauses,
  quorumReady,
  rejectedVotes,
  reports,
}: {
  activeBreaches: number;
  policyPauses: number;
  quorumReady: number;
  rejectedVotes: number;
  reports: ConsensusReport[];
}) {
  return (
    <div
      className="relative min-h-[620px] overflow-hidden rounded-[8px] border border-[#203436] p-5 text-[#E8F7F4] shadow-2xl"
      style={{
        background:
          "linear-gradient(135deg, #071113 0%, #0B1719 46%, #102326 100%)",
        boxShadow: "0 24px 80px rgba(14, 59, 67, 0.18)",
      }}
    >
      <div className="absolute inset-0 sentry-grid opacity-55" />
      <div className="relative z-10 flex items-start justify-between gap-4">
        <div>
          <p className="text-[13px] font-bold uppercase text-[#8DB9B3]">
            Onchain risk map
          </p>
          <h2 className="mt-2 text-2xl font-black">Solana policy perimeter</h2>
        </div>
        <Badge tone={activeBreaches > 0 ? "danger" : "success"}>
          {activeBreaches > 0 ? "Threshold breached" : "No breach"}
        </Badge>
      </div>

      <div className="relative z-10 mt-8 grid min-h-[360px] place-items-center">
        <div className="radar-ring absolute size-[330px] rounded-full border border-[#35D0BA]/30" />
        <div className="radar-ring absolute size-[250px] rounded-full border border-[#35D0BA]/35" />
        <div className="radar-ring absolute size-[170px] rounded-full border border-[#35D0BA]/40" />
        <div className="absolute h-px w-[380px] bg-[#35D0BA]/20" />
        <div className="absolute h-[380px] w-px bg-[#35D0BA]/20" />
        <div className="relative grid size-32 place-items-center rounded-full border border-[#35D0BA] bg-[#102326] shadow-[0_0_50px_rgba(53,208,186,0.25)]">
          <Radar className="size-12 text-[#35D0BA]" />
          <span className="mt-1 font-mono text-xs uppercase text-[#8DB9B3]">
            NCN
          </span>
        </div>
        {reports.map((report, index) => (
          <div
            className={cn(
              "absolute grid min-w-[150px] gap-1 rounded-[6px] border bg-[#102326]/95 p-3 shadow-lg",
              report.severity === "breach"
                ? "border-[#F87171]"
                : report.stale || !report.quorumMet
                  ? "border-[#F59E0B]"
                  : "border-[#35D0BA]/50",
              index === 0 && "left-4 top-24",
              index === 1 && "right-5 top-40",
              index === 2 && "bottom-14 left-[24%]",
            )}
            key={report.feedId}
          >
            <span className="font-mono text-[11px] text-[#8DB9B3]">
              {report.feedId}
            </span>
            <strong className="text-lg">{report.value}</strong>
            <span className="text-xs text-[#A9C5C2]">
              {report.votes.length} votes, {report.severity}
            </span>
          </div>
        ))}
      </div>

      <div className="relative z-10 grid gap-3 sm:grid-cols-4">
        <DarkMiniStat label="Quorum feeds" value={`${quorumReady}/${reports.length}`} />
        <DarkMiniStat label="Policy pauses" value={policyPauses.toString()} />
        <DarkMiniStat label="Rejected" value={rejectedVotes.toString()} />
        <DarkMiniStat label="Mode" value="Prototype" />
      </div>
    </div>
  );
}

function HeroMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[6px] border border-[#1b2b2d] bg-[#0d1719] p-4">
      <p className="text-[12px] font-bold uppercase text-[#8aa3a1]">{label}</p>
      <strong className="mt-2 block font-mono text-[21px] text-[#35d0ba]">
        {value}
      </strong>
    </div>
  );
}

function ScenarioTabs({
  scenario,
  setScenario,
}: {
  scenario: ScenarioMode;
  setScenario: (scenario: ScenarioMode) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2 rounded-[6px] border border-[#1b2b2d] bg-[#0d1719] p-1">
      {scenarioOptions.map((option) => (
        <button
          className={cn(
            "rounded-[4px] px-3 py-2 text-[13px] font-bold text-[#8aa3a1] transition-colors",
            scenario === option.value && "bg-[#11525c] text-white",
          )}
          key={option.value}
          onClick={() => setScenario(option.value)}
          type="button"
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function FeedStat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[11px] font-bold uppercase text-[#8aa3a1]">{label}</p>
      <p className="mt-1 font-mono text-[18px] font-bold text-[#35d0ba]">
        {value}
      </p>
    </div>
  );
}

function StatusConsole({
  activeBreaches,
  connected,
  connecting,
  disconnecting,
  policyPauses,
  rejectedVotes,
  slot,
  slotError,
  walletName,
}: {
  activeBreaches: number;
  connected: boolean;
  connecting: boolean;
  disconnecting: boolean;
  policyPauses: number;
  rejectedVotes: number;
  slot: number | null;
  slotError: string | null;
  walletName?: string;
}) {
  return (
    <Panel className="border-[#203436] bg-[#0B1719] text-[#E8F7F4]">
      <PanelHeader className="border-[#203436]">
        <div>
          <h2 className="text-[19px] font-bold text-white">Network console</h2>
          <p className="mt-1 text-sm text-[#8DB9B3]">
            Devnet RPC, wallet state, and current simulator pressure.
          </p>
        </div>
        <Signal className="size-5 text-[#35D0BA]" />
      </PanelHeader>
      <div className="grid gap-3 p-4 sm:grid-cols-2">
        <DarkMiniStat label="Confirmed slot" value={slot?.toLocaleString() ?? (slotError ? "Unavailable" : "...")} />
        <DarkMiniStat label="Wallet" value={walletStatusLabel(connected, connecting, disconnecting, walletName)} />
        <DarkMiniStat label="Breaches" value={activeBreaches.toString()} />
        <DarkMiniStat label="Pauses" value={policyPauses.toString()} />
        <DarkMiniStat label="Rejected votes" value={rejectedVotes.toString()} />
        <DarkMiniStat label="Cluster" value={sentryNetConfig.cluster.name} />
      </div>
      {slotError ? (
        <div className="mx-4 mb-4 rounded-[4px] border border-[#F59E0B]/40 bg-[#F59E0B]/10 p-3 text-sm text-[#FCD34D]">
          {slotError}. Check the configured devnet RPC.
        </div>
      ) : null}
    </Panel>
  );
}

function SelectedFeedDetail({
  actionState,
  connected,
  deploymentReady,
  feed,
  publicKey,
  report,
  stageAction,
  walletsAvailable,
}: {
  actionState: ActionState;
  connected: boolean;
  deploymentReady: boolean;
  feed: FeedDefinition;
  publicKey: string | null;
  report: ConsensusReport;
  stageAction: (action: "Submit report" | "Challenge report") => void;
  walletsAvailable: number;
}) {
  const policy = getConsumerPolicyState(report);

  return (
    <Panel>
      <PanelHeader>
        <div>
          <PanelTitle>{feed.name}</PanelTitle>
          <p className="mt-1 text-sm text-[#8aa3a1]">
            {feed.protocol} consumer: {feed.consumer}
          </p>
        </div>
        <Badge tone={policy.allowed ? "success" : "danger"}>
          {policy.label}
        </Badge>
      </PanelHeader>
      <div className="grid gap-4 p-4">
        <StateNotice
          icon={policy.allowed ? <CheckCircle2 className="size-5" /> : <AlertTriangle className="size-5" />}
          title={policy.reason}
          body={`Warn ${feed.thresholds.warn} ${feed.unit}; critical ${feed.thresholds.critical} ${feed.unit}; challenge window ${sentryNetConfig.quorum.challengeWindowSeconds}s.`}
          tone={policy.allowed ? "success" : "warning"}
        />
        <div className="grid gap-3 sm:grid-cols-3">
          <FeedStat label="Latest slot" value={report.slot ? report.slot.toLocaleString() : "No votes"} />
          <FeedStat label="Freshness" value={report.stale ? "Stale" : "Fresh"} />
          <FeedStat label="Rejected" value={report.rejectedVotes.length.toString()} />
        </div>
        <div className="rounded-[6px] border border-[#1b2b2d] bg-[#0a1314] p-3">
          <div className="flex items-center gap-2 text-sm font-bold">
            <Wallet className="size-4 text-[#35d0ba]" />
            {publicKey ?? "Wallet not connected"}
          </div>
          <p className="mt-2 text-sm text-[#8aa3a1]">
            {walletsAvailable} wallet adapters available. Actions require
            devnet deployment and initialized feed accounts.
          </p>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <Button
            disabled={!connected || !deploymentReady || actionState.status === "loading"}
            onClick={() => stageAction("Submit report")}
            type="button"
          >
            <FileTerminal className="size-4" />
            Submit report
          </Button>
          <Button
            disabled={!connected || !deploymentReady || actionState.status === "loading"}
            onClick={() => stageAction("Challenge report")}
            type="button"
            variant="outline"
          >
            <GitBranch className="size-4" />
            Challenge
          </Button>
        </div>
        <p
          className={cn(
            "rounded-[4px] border p-3 text-sm",
            actionState.status === "error" &&
              "border-[#DC2626]/25 bg-[#DC2626]/10 text-[#fca5a5]",
            actionState.status === "success" &&
              "border-[#0E9F6E]/25 bg-[#0E9F6E]/10 text-[#34d399]",
            actionState.status === "loading" &&
              "border-[#0284C7]/25 bg-[#0284C7]/10 text-[#7dd3fc]",
            actionState.status === "idle" &&
              "border-[#1b2b2d] bg-[#0d1719] text-[#8aa3a1]",
          )}
        >
          {!connected
            ? "Connect a devnet wallet to submit operator/admin actions."
            : !deploymentReady
              ? "Program deployment and feed initialization are required before reports can be signed."
              : actionState.message}
        </p>
        {report.rejectedVotes.length > 0 ? (
          <div className="rounded-[6px] border border-[#F59E0B]/40 bg-[#f59e0b]/10 p-3">
            <p className="font-bold text-[#fcd34d]">Rejected vote evidence</p>
            <div className="mt-2 grid gap-2">
              {report.rejectedVotes.map(({ vote, reason }) => (
                <p className="text-sm text-[#fcd34d]" key={`${vote.operatorId}-${vote.slot}`}>
                  <strong>{vote.operatorId}</strong>: {reason}
                </p>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </Panel>
  );
}

function Gate({
  detail,
  label,
  passed,
}: {
  detail: string;
  label: string;
  passed: boolean;
}) {
  return (
    <div className="grid gap-3 rounded-[6px] border border-[#1b2b2d] bg-[#0d1719] p-4 sm:grid-cols-[auto_1fr_auto] sm:items-center">
      <div
        className={cn(
          "grid size-10 place-items-center rounded-[6px]",
          passed ? "bg-[#0E9F6E]/10 text-[#34d399]" : "bg-[#F59E0B]/12 text-[#fcd34d]",
        )}
      >
        {passed ? <CheckCircle2 className="size-5" /> : <Clock3 className="size-5" />}
      </div>
      <div>
        <p className="font-bold">{label}</p>
        <p className="mt-1 break-all text-sm text-[#8aa3a1]">{detail}</p>
      </div>
      <Badge tone={passed ? "success" : "warning"}>
        {passed ? "Ready" : "Blocked"}
      </Badge>
    </div>
  );
}

function StateNotice({
  body,
  icon,
  title,
  tone,
}: {
  body: string;
  icon: React.ReactNode;
  title: string;
  tone: "success" | "warning" | "danger";
}) {
  return (
    <div
      className={cn(
        "flex gap-3 rounded-[6px] border p-3",
        tone === "success" && "border-[#0E9F6E]/25 bg-[#0E9F6E]/10 text-[#34d399]",
        tone === "warning" && "border-[#F59E0B]/30 bg-[#f59e0b]/10 text-[#fcd34d]",
        tone === "danger" && "border-[#DC2626]/25 bg-[#DC2626]/10 text-[#fca5a5]",
      )}
    >
      <div className="mt-0.5 shrink-0">{icon}</div>
      <div>
        <p className="font-bold">{title}</p>
        <p className="mt-1 text-sm leading-6">{body}</p>
      </div>
    </div>
  );
}

function DarkMiniStat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[4px] border border-[#203436] bg-[#071113] p-3">
      <p className="text-[11px] font-bold uppercase text-[#8DB9B3]">{label}</p>
      <strong className="mt-2 block break-words font-mono text-[16px] text-[#E8F7F4]">
        {value}
      </strong>
    </div>
  );
}

function StatusRow({
  icon,
  label,
  value,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
}) {
  return (
    <div className="grid gap-3 rounded-[6px] border border-[#1b2b2d] bg-[#0d1719] p-3 sm:grid-cols-[auto_150px_1fr] sm:items-center">
      <div className="text-[#35d0ba]">{icon}</div>
      <p className="text-sm font-bold text-[#8aa3a1]">{label}</p>
      <code className="break-all font-mono text-sm text-[#e6f1ef]">{value}</code>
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
  walletName?: string,
) {
  if (connected) {
    return walletName ? `Connected: ${walletName}` : "Connected";
  }

  if (connecting) {
    return "Connecting";
  }

  if (disconnecting) {
    return "Disconnecting";
  }

  return "Disconnected";
}
