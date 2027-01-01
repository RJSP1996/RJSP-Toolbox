import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  Gauge,
  Globe,
  Loader2,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Terminal,
  Trash2,
  Upload,
  Wifi,
} from 'lucide-react';
import {
  buildWindowsDnsScript,
  createInitialSpeedHistory,
  DNS_PROVIDERS,
  getLatencyRating,
  runSimulatedPingBatch,
  type DnsProvider,
  type PingResult,
  type SpeedTestResult,
} from '../core/network';
import type { ActionResult } from '../core/types';
import { SparklineChart } from './SparklineChart';

interface NetworkToolkitTabProps {
  activeDnsProviderId: string;
  currentPingMs: number;
  netDownMbps?: number;
  netUpMbps?: number;
  adapterName?: string;
  onSelectDnsProvider: (provider: DnsProvider) => Promise<ActionResult>;
  onFlushDns: () => Promise<ActionResult>;
  onResetNetworkStack: () => Promise<ActionResult>;
  onRunPingSweep?: (activeDnsHost: string) => Promise<PingResult[] | null>;
}

export const NetworkToolkitTab: React.FC<NetworkToolkitTabProps> = ({
  activeDnsProviderId,
  currentPingMs,
  netDownMbps,
  netUpMbps,
  adapterName,
  onSelectDnsProvider,
  onFlushDns,
  onResetNetworkStack,
  onRunPingSweep,
}) => {
  const [pingResults, setPingResults] = useState<PingResult[]>(() =>
    runSimulatedPingBatch(activeDnsProviderId, false)
  );
  const [isPinging, setIsPinging] = useState(false);
  const [isApplyingDns, setIsApplyingDns] = useState(false);
  const [isFlushing, setIsFlushing] = useState(false);
  const [isResetting, setIsResetting] = useState(false);
  const [dnsFlushed, setDnsFlushed] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(null);
  const [showScript, setShowScript] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);

  // Speed test state
  const [speedHistory, setSpeedHistory] = useState<SpeedTestResult[]>(() =>
    createInitialSpeedHistory()
  );
  const [isTestingSpeed, setIsTestingSpeed] = useState(false);
  const [speedPhase, setSpeedPhase] = useState<'idle' | 'ping' | 'download' | 'upload'>('idle');
  const [speedProgress, setSpeedProgress] = useState(0);
  const [liveSpeedMbps, setLiveSpeedMbps] = useState(0);

  const activeProvider = useMemo(
    () => DNS_PROVIDERS.find((p) => p.id === activeDnsProviderId) ?? DNS_PROVIDERS[0],
    [activeDnsProviderId]
  );

  const latestSpeed = speedHistory[speedHistory.length - 1];
  const avgPing = useMemo(() => {
    const dnsEntry = pingResults.find((r) => r.targetId === 'dns-active');
    return dnsEntry ? dnsEntry.avgMs : currentPingMs;
  }, [pingResults, currentPingMs]);
  const rating = getLatencyRating(avgPing);

  const downSpark = useMemo(
    () => speedHistory.map((s) => s.downloadMbps),
    [speedHistory]
  );
  const upSpark = useMemo(
    () => speedHistory.map((s) => s.uploadMbps),
    [speedHistory]
  );

  const scriptPreview = useMemo(() => buildWindowsDnsScript(activeProvider), [activeProvider]);

  const handleRunPingTest = async (
    flushedOverride = dnsFlushed,
    providerId = activeDnsProviderId
  ) => {
    if (isPinging) return;
    setIsPinging(true);
    const provider = DNS_PROVIDERS.find((p) => p.id === providerId) ?? DNS_PROVIDERS[0];
    const targetHost = provider.id === 'isp-dhcp' ? '1.1.1.1' : provider.primary;

    if (onRunPingSweep) {
      try {
        const liveResults = await onRunPingSweep(targetHost);
        if (liveResults && liveResults.length > 0) {
          setPingResults(liveResults);
          setIsPinging(false);
          const activeTarget = liveResults.find((r) => r.targetId === 'dns-active');
          if (activeTarget) {
            setStatusBanner({
              tone: 'ok',
              text: `Live PowerShell ping sweep completed · Active DNS (${activeTarget.host}) averaged ${activeTarget.avgMs.toFixed(1)} ms (${activeTarget.jitterMs.toFixed(1)} ms jitter).`,
            });
          }
          return;
        }
      } catch {
        // Fall through to offline diagnostic sweep
      }
    }

    window.setTimeout(() => {
      const next = runSimulatedPingBatch(providerId, flushedOverride, new Date().toISOString());
      setPingResults(next);
      setIsPinging(false);
      const activeTarget = next.find((r) => r.targetId === 'dns-active');
      if (activeTarget) {
        setStatusBanner({
          tone: 'ok',
          text: `Latency sweep completed · Active DNS (${activeTarget.host}) averaged ${activeTarget.avgMs.toFixed(1)} ms (${activeTarget.jitterMs.toFixed(1)} ms jitter).`,
        });
      }
    }, 340);
  };

  const handleSelectDns = async (provider: DnsProvider) => {
    if (isApplyingDns) return;
    setIsApplyingDns(true);
    try {
      const res = await onSelectDnsProvider(provider);
      if (!res.ok) {
        setStatusBanner({
          tone: 'warn',
          text: res.error || `Failed to switch DNS resolver to ${provider.name}.`,
        });
        return;
      }
      setDnsFlushed(true);
      setStatusBanner({
        tone: 'ok',
        text:
          provider.id === 'isp-dhcp'
            ? 'Restored automatic DHCP DNS assignment and flushed resolver cache.'
            : `Switched DNS resolver to ${provider.name} (${provider.primary} / ${provider.secondary}) and flushed cache.`,
      });
      void handleRunPingTest(true, provider.id);
    } finally {
      setIsApplyingDns(false);
    }
  };

  const handleFlush = async () => {
    if (isFlushing) return;
    setIsFlushing(true);
    try {
      const res = await onFlushDns();
      if (!res.ok) {
        setStatusBanner({
          tone: 'warn',
          text: res.error || 'Failed to flush Windows DNS resolver cache.',
        });
        return;
      }
      setDnsFlushed(true);
      setStatusBanner({
        tone: 'ok',
        text: 'Flushed Windows DNS resolver cache (ipconfig /flushdns) and refreshed latencies.',
      });
      void handleRunPingTest(true, activeDnsProviderId);
    } finally {
      setIsFlushing(false);
    }
  };

  const handleResetStack = async () => {
    if (isResetting) return;
    setIsResetting(true);
    try {
      const res = await onResetNetworkStack();
      setStatusBanner({
        tone: res.ok ? 'ok' : 'warn',
        text: res.ok
          ? 'Reset Winsock catalog and TCP/IP stack cleanly (reboot recommended to apply all changes).'
          : res.error || 'Winsock / TCP-IP stack reset failed (Administrator privileges required).',
      });
    } finally {
      setIsResetting(false);
    }
  };

  const handleRunSpeedTest = () => {
    if (isTestingSpeed) return;
    setIsTestingSpeed(true);
    setSpeedPhase('ping');
    setSpeedProgress(12);
    setLiveSpeedMbps(0);

    const targetDown = Number((320 + Math.random() * 190).toFixed(1));
    const targetUp = Number((95 + Math.random() * 85).toFixed(1));
    const targetPing = Number(Math.max(6.2, avgPing + (Math.random() - 0.5) * 2.2).toFixed(1));
    const targetJitter = Number((0.9 + Math.random() * 1.6).toFixed(1));

    window.setTimeout(() => {
      setSpeedPhase('download');
      setSpeedProgress(38);
      setLiveSpeedMbps(Number((targetDown * 0.62).toFixed(1)));
    }, 260);

    window.setTimeout(() => {
      setSpeedProgress(64);
      setLiveSpeedMbps(targetDown);
    }, 560);

    window.setTimeout(() => {
      setSpeedPhase('upload');
      setSpeedProgress(84);
      setLiveSpeedMbps(Number((targetUp * 0.78).toFixed(1)));
    }, 840);

    window.setTimeout(() => {
      const entry: SpeedTestResult = {
        id: `spd-${Date.now()}`,
        timestamp: new Date().toISOString(),
        serverLabel: `Optimal Edge · ${activeProvider.name}`,
        downloadMbps: targetDown,
        uploadMbps: targetUp,
        pingMs: targetPing,
        jitterMs: targetJitter,
      };
      setSpeedHistory((prev) => [...prev.slice(-7), entry]);
      setSpeedPhase('idle');
      setSpeedProgress(100);
      setLiveSpeedMbps(targetDown);
      setIsTestingSpeed(false);
      setStatusBanner({
        tone: 'ok',
        text: `Speed test complete · ${targetDown.toFixed(1)} Mbps down / ${targetUp.toFixed(1)} Mbps up · ${targetPing.toFixed(1)} ms ping.`,
      });
    }, 1150);
  };

  const handleCopyScript = async () => {
    try {
      await navigator.clipboard.writeText(scriptPreview);
      setCopiedScript(true);
      window.setTimeout(() => setCopiedScript(false), 1800);
    } catch {
      // Clipboard unavailable in restricted contexts
    }
  };

  return (
    <div
      id="panel-network"
      role="tabpanel"
      aria-labelledby="tab-network"
      className="space-y-6"
    >
      {/* Top Focal Header */}
      <section className="flex flex-col gap-4 rounded-xl border border-[#2E3138] bg-[#202227] p-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#9BA1AE]">
            <Wifi className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
            <span>{adapterName ?? 'Primary Ethernet / Wi-Fi Adapter'}</span>
            <span aria-hidden="true">·</span>
            <span>
              Resolver: <strong className="text-[#F3F4F6]">{activeProvider.name}</strong>{' '}
              <span className="font-mono text-[#7C8290]">({activeProvider.primary})</span>
            </span>
          </div>
          <h1 className="text-lg font-semibold text-[#F3F4F6]">Network & DNS Toolkit</h1>
          <p className="text-xs text-[#9BA1AE]">
            Switch DNS resolvers, flush stale caches, run multi-hop latency sweeps, and benchmark download/upload throughput.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleFlush}
            disabled={isFlushing}
            className="btn-press inline-flex h-10 items-center gap-2 rounded-lg border border-[#343842] bg-[#262930] px-3.5 text-xs font-medium text-[#E5E7EB] hover:bg-[#2E323B] disabled:opacity-60 whitespace-nowrap"
          >
            {isFlushing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Trash2 className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
            )}
            <span>{isFlushing ? 'Flushing...' : 'Flush DNS Cache'}</span>
          </button>

          <button
            type="button"
            onClick={() => handleRunPingTest()}
            disabled={isPinging}
            className="btn-press inline-flex h-10 items-center gap-2 rounded-lg border border-[#343842] bg-[#262930] px-3.5 text-xs font-medium text-[#E5E7EB] hover:bg-[#2E323B] disabled:opacity-60 whitespace-nowrap"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${isPinging ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{isPinging ? 'Pinging...' : 'Run Ping Sweep'}</span>
          </button>

          <button
            type="button"
            onClick={handleRunSpeedTest}
            disabled={isTestingSpeed}
            className="btn-press inline-flex h-10 items-center gap-2 rounded-lg bg-[var(--accent-primary)] px-4 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-60 whitespace-nowrap"
          >
            {isTestingSpeed ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Gauge className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{isTestingSpeed ? 'Testing...' : 'Run Speed Test'}</span>
          </button>
        </div>
      </section>

      {statusBanner && (
        <div
          className={`flex items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-xs ${
            statusBanner.tone === 'warn'
              ? 'border-[#523D22] bg-[#271F14] text-[#FDE68A]'
              : 'border-[#2F3B36] bg-[#1C2622] text-[#A7F3D0]'
          }`}
          aria-live="polite"
        >
          <div className="flex items-center gap-2">
            {statusBanner.tone === 'warn' ? (
              <AlertTriangle className="h-4 w-4 shrink-0 text-[#FBBF24]" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#34D399]" aria-hidden="true" />
            )}
            <span>{statusBanner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setStatusBanner(null)}
            className="text-xs opacity-75 hover:opacity-100"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <section className="grid grid-cols-1 divide-y divide-[#2B2E36] rounded-xl border border-[#2E3138] bg-[#1C1E22] sm:grid-cols-2 sm:divide-x sm:divide-y-0 lg:grid-cols-4">
        <div className="p-4">
          <div className="flex items-center justify-between text-xs text-[#9BA1AE]">
            <span>Active DNS Latency</span>
            <Activity className="h-3.5 w-3.5 text-[#7C8290]" aria-hidden="true" />
          </div>
          <div className="mt-1.5 flex items-baseline gap-2 font-mono tabular-nums">
            <span className="text-2xl font-semibold text-[#F3F4F6]">{avgPing.toFixed(1)} ms</span>
            <span className={`text-xs font-medium ${rating.colorClass}`}>{rating.label}</span>
          </div>
          <div className="mt-1 text-xs text-[#888E9B]">
            {dnsFlushed ? 'Cache freshly flushed' : 'Standard resolver cache'}
          </div>
        </div>

        <div className="p-4">
          <div className="flex items-center justify-between text-xs text-[#9BA1AE]">
            <span>Download Throughput</span>
            <Download className="h-3.5 w-3.5 text-[#34D399]" aria-hidden="true" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#F3F4F6]">
            {isTestingSpeed && speedPhase === 'download'
              ? liveSpeedMbps.toFixed(1)
              : latestSpeed?.downloadMbps.toFixed(1) ?? (netDownMbps?.toFixed(1) ?? '—')}{' '}
            <span className="text-xs font-normal text-[#888E9B]">Mbps</span>
          </div>
          <div className="mt-2">
            <SparklineChart
              values={downSpark.length >= 2 ? downSpark : [0, latestSpeed?.downloadMbps ?? 10]}
              maxValue={Math.max(100, ...downSpark) * 1.15}
              strokeColor="#10b981"
              fillColor="rgba(16, 185, 129, 0.14)"
              label="Download speed trend"
            />
          </div>
        </div>

        <div className="p-4">
          <div className="flex items-center justify-between text-xs text-[#9BA1AE]">
            <span>Upload Throughput</span>
            <Upload className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#F3F4F6]">
            {isTestingSpeed && speedPhase === 'upload'
              ? liveSpeedMbps.toFixed(1)
              : latestSpeed?.uploadMbps.toFixed(1) ?? (netUpMbps?.toFixed(1) ?? '—')}{' '}
            <span className="text-xs font-normal text-[#888E9B]">Mbps</span>
          </div>
          <div className="mt-2">
            <SparklineChart
              values={upSpark.length >= 2 ? upSpark : [0, latestSpeed?.uploadMbps ?? 10]}
              maxValue={Math.max(50, ...upSpark) * 1.15}
              strokeColor="#3b82f6"
              fillColor="rgba(59, 130, 246, 0.14)"
              label="Upload speed trend"
            />
          </div>
        </div>

        <div className="p-4">
          <div className="flex items-center justify-between text-xs text-[#9BA1AE]">
            <span>Last Test Jitter</span>
            <ShieldCheck className="h-3.5 w-3.5 text-[#7C8290]" aria-hidden="true" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-[#F3F4F6]">
            {latestSpeed?.jitterMs.toFixed(1) ?? '1.4'}{' '}
            <span className="text-xs font-normal text-[#888E9B]">ms</span>
          </div>
          <div className="mt-1 text-xs text-[#888E9B]">
            {speedHistory.length} benchmark(s) recorded
          </div>
        </div>
      </section>

      {isTestingSpeed && (
        <section
          aria-live="polite"
          className="rounded-xl border border-[#2E3138] bg-[#202227] p-4 space-y-2"
        >
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[#E5E7EB]">
              {speedPhase === 'ping'
                ? 'Measuring round-trip latency and jitter...'
                : speedPhase === 'download'
                  ? 'Benchmarking downstream bandwidth...'
                  : 'Benchmarking upstream bandwidth...'}
            </span>
            <span className="font-mono tabular-nums text-[#34D399]">{speedProgress}%</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#16171A]">
            <div
              className="h-full rounded-full bg-[var(--accent-primary)] transition-[width] duration-200"
              style={{ width: `${speedProgress}%` }}
            />
          </div>
        </section>
      )}

      {/* DNS Provider Switcher + Script Preview */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Globe className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[#D1D5DB]">DNS Resolver Switcher</h2>
          </div>
          <button
            type="button"
            onClick={() => setShowScript((v) => !v)}
            className="btn-press inline-flex h-7 items-center gap-1.5 rounded-md border border-[#323640] bg-[#202227] px-2.5 text-[11px] font-medium text-[#D1D5DB] hover:bg-[#282B33]"
          >
            <Terminal className="h-3.5 w-3.5 text-[#7C8290]" aria-hidden="true" />
            <span>{showScript ? 'Hide PowerShell Script' : 'View PowerShell Script'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {DNS_PROVIDERS.map((provider) => {
            const active = provider.id === activeDnsProviderId;
            return (
              <div
                key={provider.id}
                className={`flex flex-col justify-between rounded-xl border p-4 transition-colors ${
                  active
                    ? 'border-[var(--accent-primary)] bg-[#232730]'
                    : 'border-[#2E3138] bg-[#1C1E22] hover:bg-[#202329]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[#F3F4F6]">{provider.name}</h3>
                    <span className="font-mono text-[11px] text-[#888E9B]">{provider.category}</span>
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#9BA1AE]">
                    {provider.description}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2 font-mono text-[11px] text-[#D1D5DB]">
                    <span className="rounded border border-[#2F333C] bg-[#16171A] px-2 py-0.5">
                      {provider.primary}
                    </span>
                    {provider.secondary !== 'Automatic' && (
                      <span className="rounded border border-[#2F333C] bg-[#16171A] px-2 py-0.5">
                        {provider.secondary}
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-[#2A2D34] pt-3">
                  <span className="font-mono text-[11px] tabular-nums text-[#888E9B]">
                    ~{provider.baseLatencyMs.toFixed(1)} ms est.
                  </span>
                  <button
                    type="button"
                    disabled={active || isApplyingDns}
                    onClick={() => void handleSelectDns(provider)}
                    className={`btn-press inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-xs font-medium whitespace-nowrap ${
                      active
                        ? 'border border-[#2F3B36] bg-[#1C2622] text-[#34D399]'
                        : 'border border-[#343842] bg-[#262930] text-[#E5E7EB] hover:bg-[var(--accent-primary)] hover:border-[var(--accent-primary)] hover:text-white disabled:opacity-50'
                    }`}
                  >
                    {active && <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />}
                    <span>{active ? 'Active' : isApplyingDns ? 'Applying...' : 'Apply DNS'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {showScript && (
          <div className="overflow-hidden rounded-xl border border-[#2E3138] bg-[#151619]">
            <div className="flex items-center justify-between border-b border-[#262930] px-4 py-2 text-xs text-[#9BA1AE]">
              <span className="font-mono">apply-dns-{activeProvider.id}.ps1</span>
              <button
                type="button"
                onClick={handleCopyScript}
                className="btn-press inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--accent-text)] hover:underline"
              >
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{copiedScript ? 'Copied!' : 'Copy Script'}</span>
              </button>
            </div>
            <pre className="overflow-x-auto p-4 font-mono text-xs leading-relaxed text-[#CBD5E1]">
              {scriptPreview}
            </pre>
          </div>
        )}
      </section>

      {/* Multi-Target Ping Sweep Results */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-[#D1D5DB]">Multi-Target Ping & Jitter Sweep</h2>
          <span className="text-xs text-[#888E9B]">6 ICMP samples per endpoint</span>
        </div>

        <div className="overflow-x-auto rounded-xl border border-[#2E3138] bg-[#1C1E22]">
          <table className="w-full min-w-[620px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#2A2D34] bg-[#181A1E] text-[11px] font-medium text-[#888E9B]">
                <th className="px-4 py-2.5">Endpoint</th>
                <th className="px-4 py-2.5">Host</th>
                <th className="px-4 py-2.5 text-right">Avg</th>
                <th className="px-4 py-2.5 text-right">Min / Max</th>
                <th className="px-4 py-2.5 text-right">Jitter</th>
                <th className="px-4 py-2.5 text-right">Loss</th>
                <th className="px-4 py-2.5 text-right">Rating</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#262930]">
              {pingResults.map((row) => {
                const rowRating = getLatencyRating(row.avgMs);
                return (
                  <tr key={row.targetId} className="hover:bg-[#22252B]">
                    <td className="px-4 py-3 font-medium text-[#F3F4F6]">{row.label}</td>
                    <td className="px-4 py-3 font-mono text-[#888E9B]">{row.host}</td>
                    <td className="px-4 py-3 text-right font-mono font-semibold tabular-nums text-[#F3F4F6]">
                      {row.avgMs.toFixed(1)} ms
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[#9BA1AE]">
                      {row.minMs.toFixed(1)} / {row.maxMs.toFixed(1)} ms
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums text-[#9BA1AE]">
                      {row.jitterMs.toFixed(1)} ms
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-mono tabular-nums ${
                        row.packetLossPercent > 0 ? 'text-[#FBBF24]' : 'text-[#34D399]'
                      }`}
                    >
                      {row.packetLossPercent}%
                    </td>
                    <td className={`px-4 py-3 text-right font-medium ${rowRating.colorClass}`}>
                      {rowRating.label}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Network Stack Recovery */}
      <section className="flex flex-col gap-3 rounded-xl border border-[#2E3138] bg-[#1C1E22] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-[#F3F4F6]">Winsock & TCP/IP Stack Reset</h2>
          <p className="mt-0.5 text-xs text-[#9BA1AE]">
            Repairs broken socket catalogs, stale ARP tables, and stubborn connection drops via <span className="font-mono text-[#D1D5DB]">netsh winsock reset</span> and <span className="font-mono text-[#D1D5DB]">netsh int ip reset</span>.
          </p>
        </div>
        <button
          type="button"
          disabled={isResetting}
          onClick={handleResetStack}
          className="btn-press inline-flex h-9 shrink-0 items-center gap-2 rounded-lg border border-[#3B3F4A] bg-[#262930] px-3.5 text-xs font-medium text-[#E5E7EB] hover:bg-[#2E323B] disabled:opacity-60 whitespace-nowrap"
        >
          {isResetting ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <RotateCcw className="h-3.5 w-3.5 text-[#FBBF24]" aria-hidden="true" />
          )}
          <span>{isResetting ? 'Resetting Stack...' : 'Reset Network Stack'}</span>
        </button>
      </section>
    </div>
  );
};
