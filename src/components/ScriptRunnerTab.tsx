import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  Loader2,
  Play,
  Plus,
  ShieldAlert,
  Terminal,
  Trash2,
} from 'lucide-react';
import { extractDryRunTargetsFromScript } from '../core/powerTools';
import type {
  DryRunDiffItem,
  PowerShellSnippet,
  ScriptExecutionResult,
  ScriptRiskLevel,
} from '../core/types';

interface ScriptRunnerTabProps {
  snippets: PowerShellSnippet[];
  onRunSnippet: (snippet: PowerShellSnippet) => Promise<ScriptExecutionResult>;
  onSaveCustomSnippet: (snippet: PowerShellSnippet) => void;
  onDeleteCustomSnippet: (snippetId: string) => void;
  onOpenDryRunPreview: (title: string, subtitle: string, diffs: DryRunDiffItem[], onConfirm: () => void) => void;
}

export const ScriptRunnerTab: React.FC<ScriptRunnerTabProps> = ({
  snippets,
  onRunSnippet,
  onSaveCustomSnippet,
  onDeleteCustomSnippet,
  onOpenDryRunPreview,
}) => {
  const [selectedId, setSelectedId] = useState<string>(snippets[0]?.id ?? '');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [isCreating, setIsCreating] = useState(false);
  const [draftName, setDraftName] = useState('');
  const [draftRisk, setDraftRisk] = useState<ScriptRiskLevel>('Moderate');
  const [draftScript, setDraftScript] = useState(
    '# Custom PowerShell Tweak\nGet-CimInstance Win32_OperatingSystem | Select-Object CSName, FreePhysicalMemory'
  );
  const [isRunning, setIsRunning] = useState(false);
  const [lastResult, setLastResult] = useState<ScriptExecutionResult | null>(null);

  const selectedSnippet = useMemo(
    () => snippets.find((s) => s.id === selectedId) ?? snippets[0],
    [snippets, selectedId]
  );

  const filteredSnippets = useMemo(() => {
    if (categoryFilter === 'All') return snippets;
    return snippets.filter((s) => s.category === categoryFilter);
  }, [snippets, categoryFilter]);

  const executeSnippet = async (snippet: PowerShellSnippet) => {
    if (isRunning) return;
    setIsRunning(true);
    const res = await onRunSnippet(snippet);
    setLastResult(res);
    setIsRunning(false);
  };

  const handlePreviewAndRun = (snippet: PowerShellSnippet) => {
    const diffs: DryRunDiffItem[] = snippet.dryRunTargets.map((t, idx) => ({
      id: `diff-scr-${snippet.id}-${idx}`,
      kind: t.kind,
      target: t.target,
      action: `${snippet.risk} PowerShell Action`,
      before: t.before,
      after: t.after,
      impact: snippet.name,
      reversible: snippet.risk !== 'Admin',
    }));

    onOpenDryRunPreview(
      `Dry-Run Preview: ${snippet.name}`,
      'Review the affected registry paths, services, and PowerShell commands before execution.',
      diffs,
      () => {
        void executeSnippet(snippet);
      }
    );
  };

  const handleSaveCustom = () => {
    const name = draftName.trim();
    const script = draftScript.trim();
    if (!name || !script) return;
    const newSnippet: PowerShellSnippet = {
      id: `ps-custom-${Date.now()}`,
      name,
      category: 'Custom',
      description: 'User-defined PowerShell automation script saved to local workspace.',
      risk: draftRisk,
      script,
      dryRunTargets: extractDryRunTargetsFromScript(script),
      isCustom: true,
    };
    onSaveCustomSnippet(newSnippet);
    setSelectedId(newSnippet.id);
    setIsCreating(false);
    setDraftName('');
  };

  return (
    <div
      id="panel-scripts"
      role="tabpanel"
      aria-labelledby="tab-scripts"
      className="space-y-5"
    >
      <section className="flex flex-col gap-4 rounded-xl border border-[#2E3138] bg-[#202227] p-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs text-[#9BA1AE]">
            <Terminal className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
            <span>Elevated PowerShell & Registry Automation</span>
          </div>
          <h1 className="text-lg font-semibold text-[#F3F4F6]">
            Custom PowerShell Script & Tweak Runner
          </h1>
          <p className="text-xs text-[#9BA1AE]">
            Run vetted Windows performance tweaks or author custom PowerShell scripts with automated dry-run target inspection before execution.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsCreating((v) => !v)}
          className="btn-press inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--accent-primary)] px-3.5 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] shrink-0"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{isCreating ? 'Back to Library' : 'New Custom Script'}</span>
        </button>
      </section>

      {isCreating ? (
        <section className="rounded-xl border border-[#2E3138] bg-[#1C1E22] p-5 space-y-4">
          <h2 className="text-sm font-semibold text-[#F3F4F6]">Create Custom PowerShell Script</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="sm:col-span-2 space-y-1">
              <span className="block text-[11px] font-medium text-[#9BA1AE]">Script Title</span>
              <input
                type="text"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                placeholder="e.g. Clear WSL2 Virtual Memory & DNS"
                className="h-9 w-full rounded-lg border border-[#2E3138] bg-[#141619] px-3 text-xs text-[#F3F4F6] placeholder-[#6E7480] focus:border-[var(--accent-primary)] focus:outline-none"
              />
            </label>
            <label className="space-y-1">
              <span className="block text-[11px] font-medium text-[#9BA1AE]">Risk Level</span>
              <select
                value={draftRisk}
                onChange={(e) => setDraftRisk(e.target.value as ScriptRiskLevel)}
                className="h-9 w-full rounded-lg border border-[#2E3138] bg-[#141619] px-3 text-xs text-[#F3F4F6] focus:border-[var(--accent-primary)] focus:outline-none"
              >
                <option value="Safe">Safe (Read-only / Cache)</option>
                <option value="Moderate">Moderate (HKCU Registry)</option>
                <option value="Admin">Admin (System / HKLM)</option>
              </select>
            </label>
          </div>

          <label className="block space-y-1">
            <span className="block text-[11px] font-medium text-[#9BA1AE]">PowerShell Code</span>
            <textarea
              rows={8}
              value={draftScript}
              onChange={(e) => setDraftScript(e.target.value)}
              className="w-full rounded-lg border border-[#2E3138] bg-[#141619] p-3 font-mono text-xs leading-relaxed text-[#E5E7EB] focus:border-[var(--accent-primary)] focus:outline-none"
            />
          </label>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setIsCreating(false)}
              className="btn-press rounded-lg border border-[#343842] bg-[#262930] px-4 py-2 text-xs font-medium text-[#D1D5DB] hover:bg-[#2E323B]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!draftName.trim() || !draftScript.trim()}
              onClick={handleSaveCustom}
              className="btn-press rounded-lg bg-[var(--accent-primary)] px-4 py-2 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50"
            >
              Save Script to Library
            </button>
          </div>
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Left Library List */}
          <div className="lg:col-span-5 space-y-3">
            <div className="flex flex-wrap gap-1">
              {['All', 'Performance', 'Network', 'Privacy', 'Maintenance', 'Custom'].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`btn-press rounded-md px-2.5 py-1 text-[11px] font-medium ${
                    categoryFilter === cat
                      ? 'bg-[var(--accent-soft)] text-[var(--accent-text)]'
                      : 'text-[#888E9B] hover:bg-[#202227] hover:text-[#D1D5DB]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="divide-y divide-[#262930] overflow-hidden rounded-xl border border-[#2E3138] bg-[#1C1E22]">
              {filteredSnippets.map((snippet) => {
                const active = selectedSnippet?.id === snippet.id;
                return (
                  <button
                    key={snippet.id}
                    type="button"
                    onClick={() => setSelectedId(snippet.id)}
                    className={`flex w-full items-start justify-between gap-2 px-4 py-3 text-left transition-colors ${
                      active ? 'bg-[#252934]' : 'hover:bg-[#202329]'
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-xs font-semibold text-[#F3F4F6]">
                          {snippet.name}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-[10px] text-[#888E9B]">
                        <span>{snippet.category}</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            snippet.risk === 'Admin'
                              ? 'text-[#FCA5A5]'
                              : snippet.risk === 'Moderate'
                                ? 'text-[#FCD34D]'
                                : 'text-[#34D399]'
                          }
                        >
                          {snippet.risk}
                        </span>
                      </div>
                    </div>

                    {snippet.isCustom && (
                      <span
                        role="button"
                        tabIndex={0}
                        aria-label={`Delete custom script ${snippet.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onDeleteCustomSnippet(snippet.id);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.stopPropagation();
                            onDeleteCustomSnippet(snippet.id);
                          }
                        }}
                        className="rounded p-1 text-[#7C8290] hover:text-[#FCA5A5]"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Script Inspector & Runner */}
          {selectedSnippet && (
            <div className="lg:col-span-7 space-y-4">
              <div className="rounded-xl border border-[#2E3138] bg-[#1C1E22] p-5 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-sm font-semibold text-[#F3F4F6]">
                        {selectedSnippet.name}
                      </h2>
                      <span className="inline-flex items-center gap-1 rounded border border-[#343842] bg-[#16171A] px-1.5 py-0.5 text-[10px] font-medium text-[#D1D5DB]">
                        {selectedSnippet.risk === 'Admin' && (
                          <ShieldAlert className="h-3 w-3 text-[#FBBF24]" aria-hidden="true" />
                        )}
                        {selectedSnippet.risk}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-[#9BA1AE]">{selectedSnippet.description}</p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={isRunning}
                      onClick={() => handlePreviewAndRun(selectedSnippet)}
                      className="btn-press inline-flex h-8 items-center gap-1.5 rounded-md border border-[#343842] bg-[#262930] px-3 text-xs font-medium text-[#E5E7EB] hover:bg-[#2E323B] disabled:opacity-50"
                    >
                      <Eye className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
                      <span>Dry-Run & Execute</span>
                    </button>

                    <button
                      type="button"
                      disabled={isRunning}
                      onClick={() => void executeSnippet(selectedSnippet)}
                      className="btn-press inline-flex h-8 items-center gap-1.5 rounded-md bg-[var(--accent-primary)] px-3 text-xs font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-50"
                    >
                      {isRunning ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      <span>Run Now</span>
                    </button>
                  </div>
                </div>

                <pre className="overflow-x-auto rounded-lg border border-[#2A2D34] bg-[#141619] p-3.5 font-mono text-xs leading-relaxed text-[#CBD5E1]">
                  {selectedSnippet.script}
                </pre>

                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#7C8290]">
                    Affected Targets ({selectedSnippet.dryRunTargets.length})
                  </div>
                  <div className="space-y-1.5">
                    {selectedSnippet.dryRunTargets.map((t, i) => (
                      <div
                        key={i}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#282B33] bg-[#16171A] px-3 py-2 text-xs"
                      >
                        <span className="truncate font-mono text-[11px] text-[#E5E7EB]">
                          [{t.kind.toUpperCase()}] {t.target}
                        </span>
                        <span className="text-[11px] text-[#34D399]">→ {t.after}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {lastResult && (
                <div className="rounded-xl border border-[#2E3138] bg-[#141619] p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#34D399]">
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      PowerShell Console Output
                    </span>
                    <span className="font-mono text-[11px] text-[#888E9B]">
                      Exit {lastResult.exitCode} · {(lastResult.durationMs / 1000).toFixed(2)}s
                    </span>
                  </div>
                  <pre className="max-h-52 overflow-y-auto whitespace-pre-wrap font-mono text-[11px] leading-relaxed text-[#CBD5E1]">
                    {lastResult.output}
                  </pre>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
