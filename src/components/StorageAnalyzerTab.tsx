import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  Folder,
  FolderTree,
  HardDrive,
  RefreshCw,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { formatBytes } from '../core/engine';
import type { ActionResult, StorageNode } from '../core/types';

interface StorageAnalyzerTabProps {
  roots: StorageNode[];
  onQuarantineNode: (targetPath: string) => Promise<ActionResult>;
  onRescanStorage: (rootPath: string) => Promise<void>;
}

const CATEGORY_COLORS: Record<StorageNode['category'], { bg: string; label: string }> = {
  system: { bg: '#6366f1', label: 'OS & System' },
  apps: { bg: '#3b82f6', label: 'Programs & Games' },
  media: { bg: '#10b981', label: 'User Media & Work' },
  cache: { bg: '#ef4444', label: 'Caches & Temp' },
  archives: { bg: '#f59e0b', label: 'Archives & Installers' },
};

interface TreemapRect {
  node: StorageNode;
  x: number;
  y: number;
  w: number;
  h: number;
}

function layoutTreemap(
  nodes: StorageNode[],
  x: number,
  y: number,
  w: number,
  h: number
): TreemapRect[] {
  const valid = [...nodes]
    .filter((n) => n.sizeBytes > 0)
    .sort((a, b) => b.sizeBytes - a.sizeBytes);
  if (valid.length === 0 || w <= 0 || h <= 0) return [];

  const total = valid.reduce((s, n) => s + n.sizeBytes, 0);
  if (total <= 0) return [];

  const rects: TreemapRect[] = [];
  let cx = x;
  let cy = y;
  let cw = w;
  let ch = h;
  let remaining = total;

  // Binary slice-and-dice / balanced partition for crisp readable blocks
  const partition = (
    items: StorageNode[],
    rx: number,
    ry: number,
    rw: number,
    rh: number,
    sum: number
  ) => {
    if (items.length === 0 || sum <= 0) return;
    if (items.length === 1) {
      rects.push({ node: items[0], x: rx, y: ry, w: rw, h: rh });
      return;
    }

    let halfSum = 0;
    let splitIdx = 1;
    const targetHalf = sum / 2;
    for (let i = 0; i < items.length - 1; i++) {
      halfSum += items[i].sizeBytes;
      splitIdx = i + 1;
      if (halfSum >= targetHalf) break;
    }

    const first = items.slice(0, splitIdx);
    const second = items.slice(splitIdx);
    const firstSum = first.reduce((s, n) => s + n.sizeBytes, 0);
    const secondSum = sum - firstSum;
    const ratio = firstSum / sum;

    if (rw >= rh) {
      const w1 = rw * ratio;
      partition(first, rx, ry, w1, rh, firstSum);
      partition(second, rx + w1, ry, rw - w1, rh, secondSum);
    } else {
      const h1 = rh * ratio;
      partition(first, rx, ry, rw, h1, firstSum);
      partition(second, rx, ry + h1, rw, rh - h1, secondSum);
    }
  };

  void cx;
  void cy;
  void cw;
  void ch;
  void remaining;
  partition(valid, x, y, w, h, total);
  return rects;
}

export const StorageAnalyzerTab: React.FC<StorageAnalyzerTabProps> = ({
  roots,
  onQuarantineNode,
  onRescanStorage,
}) => {
  const [activeRootId, setActiveRootId] = useState<string>(roots[0]?.id ?? 'drive-c');
  const [pathTrail, setPathTrail] = useState<string[]>([]);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [banner, setBanner] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(null);

  useEffect(() => {
    if (roots.length > 0 && !roots.some((r) => r.id === activeRootId)) {
      setActiveRootId(roots[0].id);
      setPathTrail([]);
      setSelectedNodeId(null);
    }
  }, [roots, activeRootId]);

  const activeRoot = useMemo(
    () => roots.find((r) => r.id === activeRootId) ?? roots[0],
    [roots, activeRootId]
  );

  // Resolve current focused folder node from breadcrumb trail
  const { currentNode, breadcrumbs } = useMemo(() => {
    if (!activeRoot) {
      return { currentNode: null, breadcrumbs: [] as StorageNode[] };
    }
    const trail: StorageNode[] = [activeRoot];
    let curr: StorageNode = activeRoot;
    for (const segId of pathTrail) {
      const child = curr.children?.find((c) => c.id === segId);
      if (!child) break;
      trail.push(child);
      curr = child;
    }
    return { currentNode: curr, breadcrumbs: trail };
  }, [activeRoot, pathTrail]);

  const childNodes = useMemo(() => {
    if (!currentNode) return [];
    return [...(currentNode.children ?? [])].sort((a, b) => b.sizeBytes - a.sizeBytes);
  }, [currentNode]);

  const treemapRects = useMemo(() => layoutTreemap(childNodes, 0, 0, 100, 100), [childNodes]);

  const inspectedNode = useMemo(() => {
    if (selectedNodeId) {
      const found = childNodes.find((c) => c.id === selectedNodeId);
      if (found) return found;
    }
    return childNodes[0] ?? currentNode;
  }, [childNodes, selectedNodeId, currentNode]);

  const handleSelectDrive = (rootId: string) => {
    setActiveRootId(rootId);
    setPathTrail([]);
    setSelectedNodeId(null);
  };

  const handleDrillInto = (node: StorageNode) => {
    if (!node.children || node.children.length === 0) {
      setSelectedNodeId(node.id);
      return;
    }
    setPathTrail((prev) => [...prev, node.id]);
    setSelectedNodeId(null);
  };

  const handleRescan = async () => {
    if (!activeRoot || isScanning) return;
    setIsScanning(true);
    await onRescanStorage(activeRoot.path);
    setIsScanning(false);
  };

  if (!activeRoot || !currentNode) return null;

  return (
    <div
      id="panel-storage"
      role="tabpanel"
      aria-labelledby="tab-storage"
      className="space-y-5"
    >
      {/* Header */}
      <section className="flex flex-col gap-4 rounded-xl border border-[#2E3138] bg-[#202227] p-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#9BA1AE]">
            <FolderTree className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
            <span>Interactive Directory Treemap</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-[#F3F4F6]">
              {formatBytes(currentNode.sizeBytes)}
            </span>
            <span>({currentNode.fileCount.toLocaleString()} files)</span>
          </div>
          <h1 className="text-lg font-semibold text-[#F3F4F6]">
            Storage Analyzer & Folder Treemap
          </h1>
          <p className="text-xs text-[#9BA1AE]">
            Click any folder block in the treemap to drill down into nested directories, inspect cache bloat, and quarantine safe oversized folders.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex flex-wrap rounded-lg border border-[#2E3138] bg-[#16171A] p-0.5">
            {roots.map((root) => (
              <button
                key={root.id}
                type="button"
                onClick={() => handleSelectDrive(root.id)}
                className={`btn-press inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                  root.id === activeRoot.id
                    ? 'bg-[#282B33] text-[#F3F4F6]'
                    : 'text-[#888E9B] hover:text-[#D1D5DB]'
                }`}
              >
                <HardDrive className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
                <span>{root.name}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={isScanning}
            onClick={() => void handleRescan()}
            className="btn-press inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isScanning ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{isScanning ? 'Scanning...' : 'Scan Drive'}</span>
          </button>
        </div>
      </section>

      {banner && (
        <div
          role="status"
          className={`flex items-center justify-between gap-2 rounded-lg border px-4 py-2.5 text-xs ${
            banner.tone === 'warn'
              ? 'border-[#523D22] bg-[#271F14] text-[#FDE68A]'
              : 'border-[#2F3B36] bg-[#1C2622] text-[#A7F3D0]'
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.tone === 'warn' ? (
              <AlertTriangle className="h-4 w-4 shrink-0 text-[#FBBF24]" aria-hidden="true" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#34D399]" aria-hidden="true" />
            )}
            <span>{banner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-xs opacity-75 hover:opacity-100 shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Breadcrumbs + Legend */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#2E3138] bg-[#1C1E22] px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-1 text-xs">
          {pathTrail.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setPathTrail((prev) => prev.slice(0, -1));
                setSelectedNodeId(null);
              }}
              aria-label="Go up one folder"
              className="btn-press mr-1 inline-flex h-6 items-center gap-1 rounded border border-[#343842] bg-[#262930] px-2 text-[11px] font-medium text-[#E5E7EB] hover:bg-[#2E323B]"
            >
              <ArrowLeft className="h-3 w-3" aria-hidden="true" />
              <span>Up</span>
            </button>
          )}
          {breadcrumbs.map((crumb, idx) => {
            const isLast = idx === breadcrumbs.length - 1;
            return (
              <React.Fragment key={crumb.id}>
                {idx > 0 && <ChevronRight className="h-3.5 w-3.5 text-[#6E7480]" aria-hidden="true" />}
                <button
                  type="button"
                  onClick={() => {
                    setPathTrail(pathTrail.slice(0, idx));
                    setSelectedNodeId(null);
                  }}
                  className={`rounded px-1.5 py-0.5 font-mono text-xs ${
                    isLast
                      ? 'font-semibold text-[var(--accent-text)]'
                      : 'text-[#9BA1AE] hover:bg-[#262930] hover:text-[#F3F4F6]'
                  }`}
                >
                  {crumb.name}
                </button>
              </React.Fragment>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#9BA1AE]">
          {Object.entries(CATEGORY_COLORS).map(([key, meta]) => (
            <span key={key} className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-sm"
                style={{ backgroundColor: meta.bg }}
              />
              <span>{meta.label}</span>
            </span>
          ))}
        </div>
      </div>

      {/* Interactive Folder Treemap Canvas */}
      <section
        aria-label="Folder treemap visualization"
        className="rounded-xl border border-[#2E3138] bg-[#1C1E22] p-4 space-y-4"
      >
        {treemapRects.length === 0 ? (
          <div className="flex h-64 items-center justify-center rounded-lg border border-dashed border-[#2E3138] text-xs text-[#888E9B]">
            Leaf node reached ({currentNode.path}) — {formatBytes(currentNode.sizeBytes)} across{' '}
            {currentNode.fileCount.toLocaleString()} files.
          </div>
        ) : (
          <div className="relative h-[300px] w-full overflow-hidden rounded-lg border border-[#2B2E36] bg-[#121316]">
            {treemapRects.map((rect) => {
              const color = CATEGORY_COLORS[rect.node.category].bg;
              const isSelected = inspectedNode?.id === rect.node.id;
              const sharePct =
                currentNode.sizeBytes > 0
                  ? ((rect.node.sizeBytes / currentNode.sizeBytes) * 100).toFixed(1)
                  : '0';
              const hasChildren = Boolean(rect.node.children && rect.node.children.length > 0);
              const isSmall = rect.w < 14 || rect.h < 18;

              return (
                <button
                  key={rect.node.id}
                  type="button"
                  onClick={() => setSelectedNodeId(rect.node.id)}
                  onDoubleClick={() => handleDrillInto(rect.node)}
                  title={`${rect.node.name} · ${formatBytes(rect.node.sizeBytes)} (${sharePct}%)${hasChildren ? ' — Double-click to open' : ''}`}
                  style={{
                    left: `${rect.x}%`,
                    top: `${rect.y}%`,
                    width: `${rect.w}%`,
                    height: `${rect.h}%`,
                    backgroundColor: color,
                  }}
                  className={`group absolute flex flex-col justify-between overflow-hidden border border-[#121316] p-2 text-left transition-opacity ${
                    isSelected ? 'opacity-100 ring-2 ring-inset ring-white' : 'opacity-82 hover:opacity-98'
                  }`}
                >
                  {!isSmall && (
                    <>
                      <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-white drop-shadow-sm">
                        <span className="truncate">{rect.node.name}</span>
                        {hasChildren && (
                          <span className="shrink-0 rounded bg-black/30 px-1 text-[9px] font-mono">
                            DIR
                          </span>
                        )}
                      </div>
                      <div className="flex items-baseline justify-between gap-1 font-mono text-[10px] text-white/95 drop-shadow-sm">
                        <span>{formatBytes(rect.node.sizeBytes)}</span>
                        <span>{sharePct}%</span>
                      </div>
                    </>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* Selected Node Action Inspector + Ranked List */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <div className="rounded-lg border border-[#2A2D34] bg-[#181A1E] p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Folder className="h-4 w-4 text-[var(--accent-text)]" aria-hidden="true" />
              <span className="truncate text-sm font-semibold text-[#F3F4F6]">
                {inspectedNode?.name ?? currentNode.name}
              </span>
            </div>
            <div className="truncate rounded bg-[#141619] px-2.5 py-1.5 font-mono text-[11px] text-[#9BA1AE]">
              {inspectedNode?.path ?? currentNode.path}
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded border border-[#262930] bg-[#1C1E22] p-2.5">
                <div className="text-[10px] text-[#888E9B]">Footprint</div>
                <div className="mt-0.5 font-mono font-semibold text-[#F3F4F6] tabular-nums">
                  {formatBytes(inspectedNode?.sizeBytes ?? 0)}
                </div>
              </div>
              <div className="rounded border border-[#262930] bg-[#1C1E22] p-2.5">
                <div className="text-[10px] text-[#888E9B]">File Count</div>
                <div className="mt-0.5 font-mono font-semibold text-[#F3F4F6] tabular-nums">
                  {(inspectedNode?.fileCount ?? 0).toLocaleString()}
                </div>
              </div>
            </div>

            {inspectedNode && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {inspectedNode.children && inspectedNode.children.length > 0 && (
                  <button
                    type="button"
                    onClick={() => handleDrillInto(inspectedNode)}
                    className="btn-press inline-flex h-8 items-center gap-1.5 rounded-md bg-[var(--accent-primary)] px-3 text-xs font-semibold text-white hover:bg-[var(--accent-hover)]"
                  >
                    <FolderTree className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Open Folder</span>
                  </button>
                )}

                {inspectedNode.safeToClean ? (
                  <button
                    type="button"
                    onClick={async () => {
                      const targetPath = inspectedNode.path;
                      const res = await onQuarantineNode(targetPath);
                      if (res.ok) {
                        setSelectedNodeId(null);
                        setBanner({
                          tone: 'ok',
                          text: `Quarantined ${targetPath} cleanly.`,
                        });
                      } else {
                        setBanner({
                          tone: 'warn',
                          text: res.error || `Could not quarantine ${targetPath}.`,
                        });
                      }
                    }}
                    className="btn-press inline-flex h-8 items-center gap-1.5 rounded-md border border-[#542D30] bg-[#2A191B] px-3 text-xs font-semibold text-[#FCA5A5] hover:bg-[#3A2023]"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Quarantine to Recycle Bin</span>
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-[11px] text-[#FBBF24]">
                    <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                    Protected OS / User root
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="lg:col-span-2 divide-y divide-[#262930] overflow-hidden rounded-lg border border-[#2A2D34] bg-[#181A1E]">
            {childNodes.length === 0 ? (
              <div className="p-4 text-xs text-[#888E9B]">No subdirectories in this node.</div>
            ) : (
              childNodes.map((child) => {
                const pct =
                  currentNode.sizeBytes > 0
                    ? Math.round((child.sizeBytes / currentNode.sizeBytes) * 100)
                    : 0;
                const hasSub = Boolean(child.children && child.children.length > 0);
                return (
                  <div
                    key={child.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 hover:bg-[#202329]"
                  >
                    <button
                      type="button"
                      onClick={() => handleDrillInto(child)}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                    >
                      <span
                        className="h-2.5 w-2.5 shrink-0 rounded-sm"
                        style={{ backgroundColor: CATEGORY_COLORS[child.category].bg }}
                      />
                      <span className="truncate text-xs font-medium text-[#F3F4F6]">
                        {child.name}
                      </span>
                      {hasSub && (
                        <span className="rounded border border-[#343842] px-1 text-[9px] font-mono text-[#888E9B]">
                          Drill
                        </span>
                      )}
                    </button>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono text-xs tabular-nums text-[#D1D5DB]">
                        {formatBytes(child.sizeBytes)}
                      </span>
                      <span className="w-9 text-right font-mono text-[11px] tabular-nums text-[#888E9B]">
                        {pct}%
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </section>
    </div>
  );
};
