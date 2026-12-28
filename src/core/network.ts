export interface DnsProvider {
  id: string;
  name: string;
  primary: string;
  secondary: string;
  dohUrl: string;
  category: 'Speed' | 'Privacy' | 'Ad-Blocking' | 'Default';
  description: string;
  baseLatencyMs: number;
}

export interface PingResult {
  targetId: string;
  label: string;
  host: string;
  avgMs: number;
  minMs: number;
  maxMs: number;
  jitterMs: number;
  packetLossPercent: number;
  samples: number[];
  timestamp: string;
}

export interface SpeedTestResult {
  id: string;
  timestamp: string;
  serverLabel: string;
  downloadMbps: number;
  uploadMbps: number;
  pingMs: number;
  jitterMs: number;
}

export const DNS_PROVIDERS: DnsProvider[] = [
  {
    id: 'cloudflare',
    name: 'Cloudflare',
    primary: '1.1.1.1',
    secondary: '1.0.0.1',
    dohUrl: 'https://cloudflare-dns.com/dns-query',
    category: 'Speed',
    description: 'Low-latency anycast DNS resolver focused on speed and privacy.',
    baseLatencyMs: 9.4,
  },
  {
    id: 'google',
    name: 'Google Public DNS',
    primary: '8.8.8.8',
    secondary: '8.8.4.4',
    dohUrl: 'https://dns.google/dns-query',
    category: 'Speed',
    description: 'Globally distributed resolver with reliable DNSSEC validation.',
    baseLatencyMs: 13.8,
  },
  {
    id: 'quad9',
    name: 'Quad9 Security',
    primary: '9.9.9.9',
    secondary: '149.112.112.112',
    dohUrl: 'https://dns.quad9.net/dns-query',
    category: 'Privacy',
    description: 'Blocks known malicious domains automatically with zero logging.',
    baseLatencyMs: 15.2,
  },
  {
    id: 'adguard',
    name: 'AdGuard DNS',
    primary: '94.140.14.14',
    secondary: '94.140.15.15',
    dohUrl: 'https://dns.adguard-dns.com/dns-query',
    category: 'Ad-Blocking',
    description: 'Filters ad networks and trackers at the DNS level across apps.',
    baseLatencyMs: 17.6,
  },
  {
    id: 'isp-dhcp',
    name: 'ISP Default (DHCP)',
    primary: 'Automatic',
    secondary: 'Automatic',
    dohUrl: 'System default',
    category: 'Default',
    description: 'Restore automatic DNS server assignment from your router or ISP.',
    baseLatencyMs: 22.1,
  },
];

export const PING_TARGETS = [
  { id: 'gateway', label: 'Local Gateway', host: '192.168.1.1', baseMs: 1.4, spread: 0.7 },
  { id: 'dns-active', label: 'Active DNS', host: 'active', baseMs: 10.5, spread: 2.8 },
  { id: 'cloudflare-edge', label: 'Cloudflare Edge', host: '1.1.1.1', baseMs: 9.8, spread: 2.4 },
  { id: 'google-edge', label: 'Google Edge', host: '8.8.8.8', baseMs: 14.2, spread: 3.1 },
  { id: 'gaming-eu', label: 'Game Relay (EU/US)', host: 'edge.steamstatic.com', baseMs: 26.4, spread: 5.5 },
];

export function computePingSummary(
  targetId: string,
  label: string,
  host: string,
  samples: number[],
  packetLossPercent = 0,
  timestamp = new Date().toISOString()
): PingResult {
  const safe = samples.length > 0 ? samples : [0];
  const minMs = Number(Math.min(...safe).toFixed(1));
  const maxMs = Number(Math.max(...safe).toFixed(1));
  const avgMs = Number((safe.reduce((a, b) => a + b, 0) / safe.length).toFixed(1));

  let jitterTotal = 0;
  for (let i = 1; i < safe.length; i += 1) {
    jitterTotal += Math.abs(safe[i] - safe[i - 1]);
  }
  const jitterMs =
    safe.length > 1 ? Number((jitterTotal / (safe.length - 1)).toFixed(1)) : 0;

  return {
    targetId,
    label,
    host,
    avgMs,
    minMs,
    maxMs,
    jitterMs,
    packetLossPercent,
    samples: safe.map((v) => Number(v.toFixed(1))),
    timestamp,
  };
}

export function runSimulatedPingBatch(
  activeDnsProviderId = 'cloudflare',
  flushedBonus = false,
  timestamp = new Date().toISOString()
): PingResult[] {
  const provider =
    DNS_PROVIDERS.find((p) => p.id === activeDnsProviderId) ?? DNS_PROVIDERS[0];

  return PING_TARGETS.map((t, idx) => {
    const base =
      t.id === 'dns-active'
        ? provider.baseLatencyMs - (flushedBonus ? 1.8 : 0)
        : t.baseMs - (flushedBonus && t.id !== 'gateway' ? 0.6 : 0);
    const host = t.id === 'dns-active' ? provider.primary : t.host;

    const samples = Array.from({ length: 6 }, (_, i) => {
      const wave = Math.sin((i + 1) * 1.45 + idx * 0.9) * (t.spread * 0.55);
      const micro = ((Math.random() - 0.5) * t.spread) * 0.6;
      return Math.max(0.6, Number((base + wave + micro).toFixed(1)));
    });

    const packetLossPercent =
      t.id === 'gaming-eu' && Math.random() > 0.85 ? 2 : 0;

    return computePingSummary(t.id, t.label, host, samples, packetLossPercent, timestamp);
  });
}

export function createInitialSpeedHistory(): SpeedTestResult[] {
  return [
    {
      id: 'spd-init-1',
      timestamp: new Date(Date.now() - 86_400_000 * 2).toISOString(),
      serverLabel: 'Singapore · Auto Edge',
      downloadMbps: 342.8,
      uploadMbps: 118.4,
      pingMs: 12.6,
      jitterMs: 1.9,
    },
    {
      id: 'spd-init-2',
      timestamp: new Date(Date.now() - 86_400_000).toISOString(),
      serverLabel: 'Singapore · Auto Edge',
      downloadMbps: 386.2,
      uploadMbps: 132.7,
      pingMs: 10.4,
      jitterMs: 1.4,
    },
  ];
}

export function getLatencyRating(avgMs: number): {
  label: string;
  colorClass: string;
} {
  if (avgMs <= 15) return { label: 'Excellent', colorClass: 'text-[#34D399]' };
  if (avgMs <= 35) return { label: 'Good', colorClass: 'text-[var(--accent-text)]' };
  if (avgMs <= 70) return { label: 'Moderate', colorClass: 'text-[#FBBF24]' };
  return { label: 'High', colorClass: 'text-[#F87171]' };
}

export function buildWindowsDnsScript(provider: DnsProvider): string {
  if (provider.id === 'isp-dhcp') {
    return `# Reset active adapters back to DHCP DNS\nGet-NetAdapter | Where-Object Status -eq "Up" | Set-DnsClientServerAddress -ResetServerAddresses\nipconfig /flushdns`;
  }
  return `# Apply ${provider.name} DNS to active adapters\n$adapters = Get-NetAdapter | Where-Object Status -eq "Up"\nforeach ($a in $adapters) {\n  Set-DnsClientServerAddress -InterfaceIndex $a.ifIndex -ServerAddresses ("${provider.primary}", "${provider.secondary}")\n}\nipconfig /flushdns`;
}
