import { ExplorerLinks } from '@/pages/ethereum/execution/gas-profiler/components/ExplorerLinks';
import { SegmentedControl } from '@/components/Forms/SegmentedControl';
import { type JSX, useMemo, useState, useCallback, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { TabGroup, TabPanel, TabPanels } from '@headlessui/react';
import {
  CheckCircleIcon,
  ExclamationTriangleIcon,
  ArrowsRightLeftIcon,
  ChevronRightIcon,
  XMarkIcon,
  XCircleIcon,
} from '@heroicons/react/24/outline';
import { ArrowDownIcon, ArrowUpIcon } from '@heroicons/react/20/solid';
import clsx from 'clsx';
import { Alert } from '@/components/Feedback/Alert';
import { Card } from '@/components/Layout/Card';
import { Stats } from '@/components/DataDisplay/Stats';
import type { Stat } from '@/components/DataDisplay/Stats/Stats.types';
import { Tab } from '@/components/Navigation/Tab';
import { ScrollableTabs } from '@/components/Navigation/ScrollableTabs';
import { useNetwork } from '@/hooks/useNetwork';
import { useThemeColors } from '@/hooks/useThemeColors';
import { getOpcodeCategory, CATEGORY_COLORS } from '@/pages/ethereum/execution/gas-profiler/utils/opcodeUtils';
import { getEtherscanBaseUrl, isMainnet } from '@/pages/ethereum/execution/gas-profiler/utils/explorerLinks';
import type {
  BlockSimulationResult,
  TxSummary,
  OpcodeSummary,
  CallError,
  GasProfilerSimulateSearch,
} from '@/pages/ethereum/execution/gas-profiler/SimulatePage.types';
import {
  DEFAULT_SIM_TX_PAGE_SIZE,
  DEFAULT_SIM_TX_SORT,
  SIM_TX_SORT_FIELDS,
  type SimTxFilters,
  type SimTxSortField,
  filterSimulationTransactions,
  sortSimulationTransactions,
} from '@/pages/ethereum/execution/gas-profiler/utils/simulationTransactionFilters';
import { formatRangeChip } from '@/pages/ethereum/execution/gas-profiler/utils/blockTransactionFilters';
import {
  type ActiveFilterChip,
  FilterBar,
  FilterField,
  type FilterPreset,
  RangeFields,
} from '@/pages/ethereum/execution/gas-profiler/components/FilterBar';
import { ListPagination } from '@/pages/ethereum/execution/gas-profiler/components/ListPagination';
import { Input } from '@/components/Forms/Input';
import { SelectMenu } from '@/components/Forms/SelectMenu';
import { getDataVizColors } from '@/utils/dataVizColors';

const { DATA_COLORS } = getDataVizColors();

// ============================================================================
// TYPES
// ============================================================================

export interface BlockSimulationResultsV2Props {
  result: BlockSimulationResult;
  /** Names of gas params the user explicitly modified (e.g. ['SSTORE_SET', 'SLOAD_COLD']) */
  modifiedParams?: string[];
  /** Callback to enable max gas limit and open the info modal. When provided, a hint is shown on pre-execution errors. */
  onEnableMaxGasLimit?: () => void;
  className?: string;
}

interface OpcodeRowData {
  opcode: string;
  category: string;
  categoryColor: string;
  originalCount: number;
  simulatedCount: number;
  originalGas: number;
  simulatedGas: number;
  delta: number;
  absDelta: number;
}

interface CategoryGroup {
  name: string;
  color: string;
  totalOriginal: number;
  totalSimulated: number;
  delta: number;
  opcodes: OpcodeRowData[];
}

// ============================================================================
// HELPERS
// ============================================================================

function formatGas(value: number): string {
  return value.toLocaleString();
}

function formatCompactGas(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  return value.toString();
}

function formatDelta(percent: number): string {
  const sign = percent > 0 ? '+' : '';
  return `${sign}${percent.toFixed(1)}%`;
}

function getDeltaColor(percent: number): string {
  if (percent < 0) return 'text-success';
  if (percent > 0) return 'text-danger';
  return 'text-muted';
}

// ============================================================================
// TOOLTIP (portal-based, reused from original)
// ============================================================================

interface TooltipProps {
  title: string;
  description: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  width?: string;
}

function Tooltip({ title, description, children, className, style, width = 'w-56' }: TooltipProps): JSX.Element {
  const [isVisible, setIsVisible] = useState(false);
  const [position, setPosition] = useState({ top: 0, left: 0 });
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isVisible && ref.current) {
      const rect = ref.current.getBoundingClientRect();
      setPosition({ top: rect.top - 8, left: rect.left + rect.width / 2 });
    }
  }, [isVisible]);

  const tooltipContent = isVisible && (
    <div
      role="tooltip"
      className={clsx(
        'pointer-events-none fixed z-9999 -translate-x-1/2 -translate-y-full rounded-xs border border-border bg-background p-3',
        width
      )}
      style={{ top: position.top, left: position.left }}
    >
      <div className="mb-1.5 text-sm font-medium text-foreground">{title}</div>
      <div className="text-xs/5 text-muted">{description}</div>
      <div className="absolute -bottom-1 left-1/2 size-2 -translate-x-1/2 rotate-45 border-r border-b border-border bg-background" />
    </div>
  );

  return (
    <div
      ref={ref}
      className={clsx('inline-flex', className)}
      style={style}
      onMouseEnter={() => setIsVisible(true)}
      onMouseLeave={() => setIsVisible(false)}
    >
      {children}
      {tooltipContent && createPortal(tooltipContent, document.body)}
    </div>
  );
}

// ============================================================================
// CALL ERROR LIST (for Transactions tab)
// ============================================================================

/** Contained card showing call errors for one execution side */
function ErrorCard({
  label,
  errors,
  variant,
}: {
  label: string;
  errors: CallError[];
  variant: 'original' | 'simulated';
}): JSX.Element {
  const sorted = [...errors].sort((a, b) => a.depth - b.depth);
  const isSimulated = variant === 'simulated';
  const hasErrors = sorted.length > 0;

  // Call errors carry no id, so each is keyed by what it shows, with repeats of the same error numbered
  const repeats = new Map<string, number>();
  const rows = sorted.map(err => {
    const shown = `${err.depth}|${err.type}|${err.address}|${err.error}`;
    const repeat = repeats.get(shown) ?? 0;
    repeats.set(shown, repeat + 1);
    return { err, key: `${shown}|${repeat}` };
  });

  return (
    <div
      className={clsx(
        'overflow-hidden rounded-xs border',
        isSimulated && hasErrors ? 'border-danger-20 bg-danger-3' : 'border-border-50 bg-surface-20'
      )}
    >
      {/* Header */}
      <div
        className={clsx(
          'flex items-center gap-2 border-b px-3 py-2',
          isSimulated && hasErrors ? 'border-danger-15 bg-danger-5' : 'border-border-30'
        )}
      >
        <div
          className={clsx(
            'size-1.5 shrink-0 rounded-full',
            hasErrors ? (isSimulated ? 'bg-danger' : 'bg-warning') : 'bg-success'
          )}
        />
        <span className="text-xs font-semibold text-foreground">{label}</span>
      </div>

      {/* Body */}
      <div className="px-3 py-2.5">
        {hasErrors ? (
          <div className="space-y-0.5 overflow-x-auto">
            {rows.map(({ err, key }) => (
              <div
                key={key}
                className="flex items-center gap-1.5 py-0.5 whitespace-nowrap"
                style={{ paddingLeft: `${err.depth * 16}px` }}
              >
                {err.depth > 0 && <span className="text-2xs text-muted-40">{'\u2514'}</span>}
                <span
                  className={clsx(
                    'shrink-0 rounded-xs px-1 py-px font-mono text-2xs font-semibold',
                    isSimulated ? 'bg-danger-10 text-danger' : 'bg-warning-10 text-warning'
                  )}
                >
                  {err.type}
                </span>
                <span className="font-mono text-2xs text-foreground-70">{err.address}</span>
                <span className="font-mono text-2xs text-danger-70">({err.error})</span>
              </div>
            ))}
          </div>
        ) : (
          <div className="flex items-center gap-1.5 text-xs text-success">
            <CheckCircleIcon className="size-3.5" />
            <span>No internal call errors</span>
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// GAS COMPARISON SECTION
// ============================================================================

/** Execution and state gas of a block from Glamsterdam on; its gas is the larger of the two (EIP-8037) */
function GasDimensions({ result: { original, simulated } }: { result: BlockSimulationResult }): JSX.Element | null {
  if (original.executionGasUsed === undefined && simulated.executionGasUsed === undefined) return null;

  const rows = [
    { label: 'Execution', original: original.executionGasUsed, simulated: simulated.executionGasUsed },
    { label: 'State', original: original.stateGasUsed, simulated: simulated.stateGasUsed },
  ];

  return (
    <div className="border-t border-border-30 pt-2">
      <table className="w-full text-right text-xs">
        <caption className="pb-1 text-left text-muted">
          The block uses the larger of its execution and state gas
        </caption>
        <thead>
          <tr className="text-muted">
            <th scope="col" className="text-left font-medium">
              Gas
            </th>
            <th scope="col" className="font-medium">
              Original
            </th>
            <th scope="col" className="font-medium">
              Simulated
            </th>
          </tr>
        </thead>
        <tbody className="font-mono text-foreground tabular-nums">
          {rows.map(row => (
            <tr key={row.label}>
              <th scope="row" className="text-left font-sans font-medium text-muted">
                {row.label}
              </th>
              <td>{formatGas(row.original ?? 0)}</td>
              <td>{formatGas(row.simulated ?? 0)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function GasComparisonSection({
  result,
  overallDelta,
}: {
  result: BlockSimulationResult;
  overallDelta: number;
}): JSX.Element {
  const gasLimit = result.simulated.gasLimit;
  const origPct = Math.min((result.original.gasUsed / gasLimit) * 100, 100);
  const simPct = Math.min((result.simulated.gasUsed / gasLimit) * 100, 100);
  const isIncrease = result.simulated.gasUsed > result.original.gasUsed;
  const absDelta = Math.abs(result.simulated.gasUsed - result.original.gasUsed);

  const simBarColor = overallDelta > 5 ? 'bg-danger-30' : overallDelta < -5 ? 'bg-success-25' : 'bg-primary-25';

  return (
    <div className="space-y-2">
      {/* Original row */}
      <Tooltip
        title="Original Gas"
        description={
          <span>
            Gas consumed by the block as executed on-chain.
            <br />
            <span className="font-mono">{formatGas(result.original.gasUsed)}</span> of{' '}
            <span className="font-mono">{formatGas(gasLimit)}</span> gas limit ({Math.round(origPct)}% utilization).
          </span>
        }
        className="flex w-full items-center gap-3"
      >
        <div className="w-20 shrink-0 text-xs font-medium text-muted">Original</div>
        <div className="w-28 shrink-0 text-right font-mono text-sm font-bold text-muted tabular-nums">
          {formatGas(result.original.gasUsed)}
        </div>
        <div className="relative h-2 flex-1 overflow-hidden rounded-full bg-border-20">
          <div
            className="absolute inset-y-0 left-0 rounded-full bg-foreground-15 transition-all duration-500"
            style={{ width: `${origPct}%` }}
          />
        </div>
        <div className="w-8 shrink-0 text-right font-mono text-xs text-muted tabular-nums">{Math.round(origPct)}%</div>
      </Tooltip>

      {/* Simulated row */}
      <Tooltip
        title="Simulated Gas"
        description={
          <span>
            Gas consumed after applying your modified gas schedule.
            <br />
            {isIncrease ? '+' : '\u2212'}
            <span className="font-mono">{formatGas(absDelta)}</span> gas ({formatDelta(overallDelta)}) compared to
            original.
          </span>
        }
        className="flex w-full items-center gap-3"
      >
        <div className="w-20 shrink-0 text-xs font-medium text-muted">Simulated</div>
        <div
          className={clsx(
            'w-28 shrink-0 text-right font-mono text-sm font-bold tabular-nums',
            getDeltaColor(overallDelta)
          )}
        >
          {formatGas(result.simulated.gasUsed)}
        </div>
        <div className="relative h-2 flex-1 overflow-hidden rounded-full bg-border-20">
          <div
            className={clsx('absolute inset-y-0 left-0 rounded-full transition-all duration-500', simBarColor)}
            style={{ width: `${simPct}%` }}
          />
          {/* Original position marker on simulated bar */}
          <div className="absolute inset-y-0 z-10 w-px bg-foreground-40" style={{ left: `${origPct}%` }} />
        </div>
        <div className="w-8 shrink-0 text-right font-mono text-xs text-muted tabular-nums">{Math.round(simPct)}%</div>
      </Tooltip>

      <GasDimensions result={result} />

      {/* Footer: delta + limit status */}
      <div className="flex items-center justify-between border-t border-border-30 pt-2">
        <div className="flex items-center gap-2">
          <span className={clsx('font-mono text-sm font-bold tabular-nums', getDeltaColor(overallDelta))}>
            {formatDelta(overallDelta)}
          </span>
          <span className="font-mono text-xs text-muted tabular-nums">
            ({isIncrease ? '+' : '\u2212'}
            {formatCompactGas(absDelta)} gas)
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          {result.simulated.wouldExceedLimit ? (
            <>
              <ExclamationTriangleIcon className="size-3 text-danger" />
              <span className="text-xs font-medium text-danger">Exceeds limit</span>
            </>
          ) : (
            <>
              <CheckCircleIcon className="size-3 text-success" />
              <span className="text-xs text-success">Within limit</span>
            </>
          )}
          <span className="text-xs text-muted">{formatCompactGas(gasLimit)}</span>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// EXECUTION HEALTH INDICATORS
// ============================================================================

function ExecutionHealthSection({
  divergenceSummary,
  totalTransactions,
}: {
  divergenceSummary: {
    divergedCount: number;
    statusChanges: number;
    totalOriginalReverts: number;
    totalSimulatedReverts: number;
    additionalReverts: number;
  };
  totalTransactions: number;
}): JSX.Element {
  const themeColors = useThemeColors();
  const hasDivergence =
    divergenceSummary.divergedCount > 0 ||
    divergenceSummary.statusChanges > 0 ||
    divergenceSummary.additionalReverts !== 0;

  if (!hasDivergence) {
    return <Alert variant="success" description="No execution divergence — all transaction paths unchanged" />;
  }

  const divergedColor = divergenceSummary.divergedCount > 0 ? themeColors.warning : themeColors.success;
  const statusColor = divergenceSummary.statusChanges > 0 ? themeColors.danger : themeColors.success;
  const revertsColor =
    divergenceSummary.additionalReverts > 0
      ? themeColors.danger
      : divergenceSummary.additionalReverts < 0
        ? themeColors.success
        : themeColors.muted;

  const stats: Stat[] = [
    {
      id: 'diverged',
      name: 'Diverged',
      value: String(divergenceSummary.divergedCount),
      icon: ArrowsRightLeftIcon,
      iconColor: divergedColor,
      valueClassName: divergenceSummary.divergedCount > 0 ? 'text-warning' : 'text-foreground',
      subtitle:
        totalTransactions > 0 && divergenceSummary.divergedCount > 0
          ? `${((divergenceSummary.divergedCount / totalTransactions) * 100).toFixed(1)}% of txs`
          : 'all paths unchanged',
      accentColor: `${divergedColor}33`,
    },
    {
      id: 'status',
      name: 'Status Changes',
      value: String(divergenceSummary.statusChanges),
      icon: ExclamationTriangleIcon,
      iconColor: statusColor,
      valueClassName: divergenceSummary.statusChanges > 0 ? 'text-danger' : 'text-foreground',
      subtitle: divergenceSummary.statusChanges > 0 ? 'tx outcomes changed' : 'all outcomes preserved',
      accentColor: `${statusColor}33`,
    },
    {
      id: 'reverts',
      name: 'Internal Reverts',
      value: `${divergenceSummary.additionalReverts > 0 ? '+' : ''}${divergenceSummary.additionalReverts}`,
      icon: XMarkIcon,
      iconColor: revertsColor,
      valueClassName:
        divergenceSummary.additionalReverts > 0
          ? 'text-danger'
          : divergenceSummary.additionalReverts < 0
            ? 'text-success'
            : 'text-foreground',
      subtitle:
        divergenceSummary.totalOriginalReverts > 0 || divergenceSummary.totalSimulatedReverts > 0
          ? `${divergenceSummary.totalOriginalReverts} \u2192 ${divergenceSummary.totalSimulatedReverts} total`
          : undefined,
      accentColor: `${revertsColor}33`,
    },
  ];

  return <Stats stats={stats} gridClassName="grid grid-cols-3 gap-3" />;
}

// ============================================================================
// OPCODE COMPARISON ROW
// ============================================================================

function OpcodeRow({ op, maxGas }: { op: OpcodeRowData; maxGas: number }): JSX.Element {
  const origWidth = maxGas > 0 ? (op.originalGas / maxGas) * 100 : 0;
  const simWidth = maxGas > 0 ? (op.simulatedGas / maxGas) * 100 : 0;
  const hasCountChange = op.originalCount !== op.simulatedCount;

  return (
    <Tooltip
      title={
        op.opcode.startsWith('PC_') ? op.opcode.slice(3) : op.opcode.startsWith('TX_') ? op.opcode.slice(3) : op.opcode
      }
      width="w-auto"
      description={
        <div className="grid grid-cols-auto-1fr gap-x-3 gap-y-1 whitespace-nowrap">
          <span className="text-muted">Original</span>
          <span className="text-right font-mono tabular-nums">{formatGas(op.originalGas)}</span>
          <span className="text-muted">Simulated</span>
          <span className="text-right font-mono tabular-nums">{formatGas(op.simulatedGas)}</span>
          <span className="text-muted">Delta</span>
          <span className={clsx('text-right font-mono font-semibold tabular-nums', getDeltaColor(op.delta))}>
            {formatDelta(op.delta)}
          </span>
          {hasCountChange && (
            <>
              <span className="text-muted">Executions</span>
              <span className="text-right font-mono tabular-nums">
                {formatGas(op.originalCount)} &rarr; {formatGas(op.simulatedCount)}
              </span>
            </>
          )}
        </div>
      }
      // The ! outranks the tooltip's own inline-flex
      className="block!"
    >
      <div className="group rounded-xs py-1.5 pl-2 transition-colors hover:bg-surface-40">
        {/* Main row — mirrors category header pattern */}
        <div className="flex items-center gap-2">
          <div className="size-2 shrink-0 rounded-full" style={{ backgroundColor: op.categoryColor }} />
          <span className="font-mono text-xs font-semibold text-foreground">
            {op.opcode.startsWith('PC_')
              ? op.opcode.slice(3)
              : op.opcode.startsWith('TX_')
                ? op.opcode.slice(3)
                : op.opcode}
          </span>
          {hasCountChange && (
            <span className="font-mono text-2xs text-muted tabular-nums">
              {formatGas(op.originalCount)} &rarr; {formatGas(op.simulatedCount)} execs
            </span>
          )}
          <div className="flex-1" />
          <span className="mr-1 font-mono text-xs text-muted tabular-nums">
            {formatCompactGas(op.originalGas)} &rarr; {formatCompactGas(op.simulatedGas)}
          </span>
          <span className={clsx('font-mono text-xs font-bold tabular-nums', getDeltaColor(op.delta))}>
            {formatDelta(op.delta)}
          </span>
        </div>
        {/* Mini before/after bars */}
        <div className="mt-1 ml-4 space-y-px">
          <div className="relative h-1 overflow-hidden rounded-full bg-border-15">
            <div
              className="absolute inset-y-0 left-0 rounded-full bg-foreground-12 transition-all duration-500"
              style={{ width: `${Math.max(origWidth, origWidth > 0 ? 0.5 : 0)}%` }}
            />
          </div>
          <div className="relative h-1 overflow-hidden rounded-full bg-border-15">
            <div
              className="absolute inset-y-0 left-0 rounded-full transition-all duration-500"
              style={{
                width: `${Math.max(simWidth, simWidth > 0 ? 0.5 : 0)}%`,
                backgroundColor: `${op.categoryColor}60`,
              }}
            />
          </div>
        </div>
      </div>
    </Tooltip>
  );
}

// ============================================================================
// OPCODE BREAKDOWN SECTION (category-grouped)
// ============================================================================

function OpcodeBreakdownSection({
  categoryData,
  maxGas,
  modifiedParams,
}: {
  categoryData: CategoryGroup[];
  maxGas: number;
  modifiedParams?: string[];
}): JSX.Element {
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(() => {
    const expanded = new Set<string>();

    if (modifiedParams && modifiedParams.length > 0) {
      // Map modified gas params to their categories, then expand those categories
      const modifiedCategories = new Set(modifiedParams.map(p => getOpcodeCategory(p)));
      for (const cat of categoryData) {
        if (modifiedCategories.has(cat.name)) {
          expanded.add(cat.name);
        }
      }
    }

    // Fallback: if no modified params matched, expand categories with delta changes
    if (expanded.size === 0) {
      for (const cat of categoryData) {
        if (Math.abs(cat.delta) > 0.1 || cat.opcodes.some(o => Math.abs(o.delta) > 0.1)) {
          expanded.add(cat.name);
        }
      }
    }

    // Final fallback: expand top 3 by gas
    if (expanded.size === 0) {
      categoryData.slice(0, 3).forEach(c => expanded.add(c.name));
    }

    return expanded;
  });

  const toggleCategory = useCallback((name: string) => {
    setExpandedCategories(prev => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  }, []);

  return (
    <div>
      {/* Category groups */}
      <div className="divide-y divide-border-30">
        {categoryData.map(cat => {
          const isExpanded = expandedCategories.has(cat.name);
          return (
            <div key={cat.name}>
              {/* Category header */}
              <button
                type="button"
                onClick={() => toggleCategory(cat.name)}
                className="flex w-full items-center gap-2 py-2.5 text-left transition-colors hover:bg-surface-30"
              >
                <ChevronRightIcon
                  className={clsx('size-3 text-muted transition-transform duration-200', isExpanded && 'rotate-90')}
                />
                <div className="size-2.5 rounded-full" style={{ backgroundColor: cat.color }} />
                <span className="text-xs font-semibold text-foreground">{cat.name}</span>
                <span className="text-xs text-muted">
                  ({cat.opcodes.length}{' '}
                  {cat.name === 'Precompiles'
                    ? 'contract'
                    : cat.name === 'Intrinsic Gas' || cat.name === 'Transaction Runtime'
                      ? 'parameter'
                      : 'opcode'}
                  {cat.opcodes.length !== 1 ? 's' : ''})
                </span>
                <div className="flex-1" />
                <span className="mr-1 font-mono text-xs text-muted tabular-nums">
                  {formatCompactGas(cat.totalOriginal)} &rarr; {formatCompactGas(cat.totalSimulated)}
                </span>
                <span className={clsx('font-mono text-xs font-bold tabular-nums', getDeltaColor(cat.delta))}>
                  {formatDelta(cat.delta)}
                </span>
              </button>

              {/* Opcode rows */}
              {isExpanded && (
                <div className="mb-1 ml-1.5 rounded-xs border-l-2 border-border-40 bg-surface-30 py-1 pl-3">
                  {cat.opcodes.map(op => (
                    <OpcodeRow key={op.opcode} op={op} maxGas={maxGas} />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ============================================================================
// TRANSACTION IMPACT VIEW (card-based, self-contained)
// ============================================================================

const SIMULATE_ROUTE = '/ethereum/execution/gas-profiler/simulate';

const SIM_SORT_LABELS: Record<SimTxSortField, string> = {
  impact: 'Impact',
  delta: 'Gas change',
  index: 'Index',
  originalGas: 'Original gas',
  simulatedGas: 'Simulated gas',
  reverts: 'Reverts',
};

const SIM_STATUS_LABELS = { succeeded: 'Succeeded', failed: 'Failed' } as const;
const SIM_CHANGE_LABELS = { up: 'More gas', down: 'Less gas', none: 'Unchanged' } as const;

/** URL keys for each filter, so a filtered view of the simulation can be shared */
const SIM_FILTER_PARAMS = {
  q: 'txQ',
  diverged: 'txDiverged',
  statusChanged: 'txStatusChanged',
  errors: 'txErrors',
  status: 'txStatus',
  change: 'txChange',
  gasMin: 'txGasMin',
  gasMax: 'txGasMax',
  impactMin: 'txImpactMin',
} as const satisfies Record<keyof SimTxFilters, keyof GasProfilerSimulateSearch>;

function TransactionImpactView({
  transactions,
  blockNumber,
  onEnableMaxGasLimit,
}: {
  transactions: TxSummary[];
  blockNumber: number;
  onEnableMaxGasLimit?: () => void;
}): JSX.Element {
  const { currentNetwork } = useNetwork();
  const search = useSearch({ from: SIMULATE_ROUTE }) as GasProfilerSimulateSearch;
  const navigate = useNavigate({ from: SIMULATE_ROUTE });
  const [expandedTxs, setExpandedTxs] = useState<Set<string>>(() => new Set());

  const toggleExpand = useCallback((hash: string) => {
    setExpandedTxs(prev => {
      const next = new Set(prev);
      if (next.has(hash)) next.delete(hash);
      else next.add(hash);
      return next;
    });
  }, []);

  const filters: SimTxFilters = useMemo(
    () =>
      Object.fromEntries(
        (Object.keys(SIM_FILTER_PARAMS) as (keyof SimTxFilters)[]).map(key => [key, search[SIM_FILTER_PARAMS[key]]])
      ) as SimTxFilters,
    [search]
  );
  const sortBy: SimTxSortField = search.txSort ?? DEFAULT_SIM_TX_SORT;
  const sortDir = search.txDir ?? 'desc';
  const pageSize = search.txPageSize ?? DEFAULT_SIM_TX_PAGE_SIZE;

  /** Write filter changes to the URL and return to the first page */
  const update = useCallback(
    (patch: Partial<SimTxFilters>, extra: Partial<GasProfilerSimulateSearch> = {}, replace = false) => {
      const mapped = Object.fromEntries(
        Object.entries(patch).map(([key, value]) => [SIM_FILTER_PARAMS[key as keyof SimTxFilters], value])
      );
      navigate({
        search: prev => {
          const next: Record<string, unknown> = { ...prev, txPage: undefined, ...mapped, ...extra };
          for (const key of Object.keys(next)) {
            if (next[key] === '' || next[key] === undefined || next[key] === false) delete next[key];
          }
          return next as GasProfilerSimulateSearch;
        },
        replace,
        resetScroll: false,
      });
    },
    [navigate]
  );

  const clearAll = useCallback(
    () =>
      update(Object.fromEntries(Object.keys(SIM_FILTER_PARAMS).map(key => [key, undefined])) as Partial<SimTxFilters>),
    [update]
  );
  const handleSearchChange = useCallback((q: string) => update({ q }, {}, true), [update]);

  const filteredAndSorted = useMemo(
    () => sortSimulationTransactions(filterSimulationTransactions(transactions, filters), sortBy, sortDir),
    [transactions, filters, sortBy, sortDir]
  );

  const pageCount = Math.max(1, Math.ceil(filteredAndSorted.length / pageSize));
  const pageIndex = Math.min(search.txPage ?? 0, pageCount - 1);
  const pageRows = filteredAndSorted.slice(pageIndex * pageSize, (pageIndex + 1) * pageSize);

  const presetDefs: { id: string; label: string; key: 'diverged' | 'statusChanged' | 'errors'; dot: string }[] = [
    { id: 'diverged', label: 'Diverged', key: 'diverged', dot: 'bg-warning' },
    { id: 'status', label: 'Status changed', key: 'statusChanged', dot: 'bg-danger' },
    { id: 'errors', label: 'Errors', key: 'errors', dot: 'bg-danger' },
  ];
  const presets: FilterPreset[] = presetDefs.map(def => {
    const active = !!filters[def.key];
    const count = filterSimulationTransactions(transactions, { [def.key]: true }).length;
    return {
      id: def.id,
      label: def.label,
      icon: <span className={clsx('size-1.5 rounded-full', def.dot)} />,
      count,
      active,
      disabled: !active && count === 0,
      onToggle: () => update({ [def.key]: active ? undefined : true }),
    };
  });

  const chips: ActiveFilterChip[] = [];
  const addChip = (id: string, label: string, value: string | undefined, clear: Partial<SimTxFilters>): void => {
    if (value) chips.push({ id, label, value, onRemove: () => update(clear) });
  };
  for (const def of presetDefs) {
    if (filters[def.key])
      chips.push({ id: def.id, label: 'Only', value: def.label, onRemove: () => update({ [def.key]: undefined }) });
  }
  addChip('status', 'Simulated status', filters.status && SIM_STATUS_LABELS[filters.status], { status: undefined });
  addChip('change', 'Gas change', filters.change && SIM_CHANGE_LABELS[filters.change], { change: undefined });
  addChip('gas', 'Original gas', formatRangeChip(filters.gasMin, filters.gasMax), {
    gasMin: undefined,
    gasMax: undefined,
  });
  addChip('impact', 'Impact', filters.impactMin !== undefined ? `≥${filters.impactMin}%` : undefined, {
    impactMin: undefined,
  });

  const [draft, setDraft] = useState<SimTxFilters>({});
  const setDraftValue = <K extends keyof SimTxFilters>(key: K, value: SimTxFilters[K]): void =>
    setDraft(prev => ({ ...prev, [key]: value === '' ? undefined : value }));

  const dialogContent = (
    <>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <FilterField label="Simulated status">
          <SegmentedControl
            ariaLabel="Simulated status"
            value={draft.status ?? ''}
            onChange={value => setDraftValue('status', (value || undefined) as SimTxFilters['status'])}
            options={[
              { value: '', label: 'All' },
              { value: 'succeeded', label: SIM_STATUS_LABELS.succeeded },
              { value: 'failed', label: SIM_STATUS_LABELS.failed },
            ]}
          />
        </FilterField>
        <FilterField label="Gas change">
          <SegmentedControl
            ariaLabel="Gas change"
            value={draft.change ?? ''}
            onChange={value => setDraftValue('change', (value || undefined) as SimTxFilters['change'])}
            options={[
              { value: '', label: 'All' },
              { value: 'up', label: SIM_CHANGE_LABELS.up },
              { value: 'down', label: SIM_CHANGE_LABELS.down },
              { value: 'none', label: SIM_CHANGE_LABELS.none },
            ]}
          />
        </FilterField>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <FilterField label="Original gas">
          <RangeFields
            min={draft.gasMin}
            max={draft.gasMax}
            onMinChange={v => setDraftValue('gasMin', v)}
            onMaxChange={v => setDraftValue('gasMax', v)}
          />
        </FilterField>
        <FilterField label="Minimum impact (%)">
          <Input size="sm">
            <Input.Field
              type="number"
              min={0}
              step="any"
              inputMode="decimal"
              value={draft.impactMin ?? ''}
              onChange={e =>
                setDraftValue('impactMin', e.target.value === '' ? undefined : Math.abs(Number(e.target.value)))
              }
              placeholder="0"
              aria-label="Minimum impact (%)"
            />
          </Input>
        </FilterField>
      </div>
    </>
  );

  const sortControl = (
    <div className="flex items-center gap-2">
      <span className="text-xs font-medium text-muted">Sort</span>
      <SelectMenu
        value={sortBy}
        onChange={(value: SimTxSortField) =>
          update({}, { txSort: value === DEFAULT_SIM_TX_SORT ? undefined : value, txDir: undefined })
        }
        options={SIM_TX_SORT_FIELDS.map(field => ({ value: field, label: SIM_SORT_LABELS[field] }))}
        expandToFit
        rounded
      />
      <SegmentedControl
        ariaLabel="Sort direction"
        value={sortDir}
        onChange={value => update({}, { txDir: value === 'desc' ? undefined : value })}
        options={[
          {
            value: 'desc',
            label: (
              <>
                <ArrowDownIcon className="size-3.5" />
                <span className="sr-only">Descending</span>
              </>
            ),
          },
          {
            value: 'asc',
            label: (
              <>
                <ArrowUpIcon className="size-3.5" />
                <span className="sr-only">Ascending</span>
              </>
            ),
          },
        ]}
      />
    </div>
  );

  return (
    <div>
      <FilterBar
        search={filters.q ?? ''}
        onSearchChange={handleSearchChange}
        searchPlaceholder="Hash, address or error"
        presets={presets}
        chips={chips}
        onClearAll={clearAll}
        shownCount={filteredAndSorted.length}
        totalCount={transactions.length}
        noun="transactions"
        dialogTitle="Filter transactions"
        onDialogOpen={() => setDraft({ ...filters, q: undefined })}
        onDialogApply={() =>
          update({
            ...Object.fromEntries(Object.keys(SIM_FILTER_PARAMS).map(k => [k, undefined])),
            ...draft,
            q: filters.q,
          })
        }
        onDialogReset={() => setDraft({})}
        dialogContent={dialogContent}
        trailing={sortControl}
      />

      {/* Transaction cards */}
      <div className="divide-y divide-border-20">
        {pageRows.map(tx => {
          const statusChanged = tx.originalStatus !== tx.simulatedStatus;
          const hasErrors = (tx.originalErrors?.length ?? 0) > 0 || (tx.simulatedErrors?.length ?? 0) > 0;
          const hasPreExecError = !!tx.error;
          const isExpanded = expandedTxs.has(tx.hash);
          const isNotable = statusChanged || tx.diverged || hasErrors || hasPreExecError;
          const absDelta = Math.abs(tx.simulatedGas - tx.originalGas);

          return (
            <div key={tx.hash} className="py-1">
              {/* Collapsed row — always visible */}
              <button
                type="button"
                onClick={() => toggleExpand(tx.hash)}
                className="flex w-full items-center gap-2 rounded-xs px-1 py-2 text-left transition-colors hover:bg-surface-40"
              >
                <ChevronRightIcon
                  className={clsx(
                    'size-3 shrink-0 text-muted transition-transform duration-200',
                    isExpanded && 'rotate-90'
                  )}
                />
                <span className="w-7 shrink-0 text-right font-mono text-xs text-muted tabular-nums">{tx.index}</span>
                <span className="font-mono text-xs text-primary">
                  {tx.hash.slice(0, 10)}...{tx.hash.slice(-8)}
                </span>

                {/* Simulated status icon */}
                {tx.simulatedStatus === 'success' ? (
                  <CheckCircleIcon className="size-4 shrink-0 text-success" />
                ) : (
                  <XCircleIcon className="size-4 shrink-0 text-danger" />
                )}

                {/* Tiny indicator dots for notable items */}
                {isNotable && (
                  <div className="flex items-center gap-1">
                    {statusChanged && <div className="size-1.5 rounded-full bg-danger" title="Status changed" />}
                    {tx.diverged && <div className="size-1.5 rounded-full bg-warning" title="Diverged" />}
                    {hasErrors && !statusChanged && (
                      <div className="size-1.5 rounded-full bg-danger" title="Call errors" />
                    )}
                  </div>
                )}

                <div className="flex-1" />
                <span className="mr-1 font-mono text-xs text-muted tabular-nums">
                  {formatGas(tx.originalGas)} &rarr; {formatGas(tx.simulatedGas)}
                </span>
                <span className={clsx('font-mono text-xs font-bold tabular-nums', getDeltaColor(tx.deltaPercent))}>
                  {formatDelta(tx.deltaPercent)}
                </span>
              </button>

              {/* Expanded detail section */}
              {isExpanded && (
                <div className="mt-1 mb-2 ml-5 rounded-xs border-l-2 border-border-40 bg-surface-20 p-3">
                  {/* Detail grid */}
                  <dl className="grid grid-cols-2 gap-x-8 gap-y-4 md:grid-cols-4">
                    <div>
                      <dt className="text-xs text-muted">Status</dt>
                      <dd className="mt-1 text-sm font-semibold">
                        {statusChanged ? (
                          <span className="text-danger">
                            {tx.originalStatus === 'success' ? 'Success' : 'Failed'} &rarr;{' '}
                            {tx.simulatedStatus === 'success' ? 'Success' : 'Failed'}
                          </span>
                        ) : (
                          <span className={tx.originalStatus === 'success' ? 'text-success' : 'text-danger'}>
                            {tx.originalStatus === 'success' ? 'Success' : 'Failed'}
                          </span>
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted">Diverged</dt>
                      <dd className="mt-1 text-sm font-semibold">
                        <Tooltip
                          title="Execution Divergence"
                          description={
                            tx.diverged
                              ? statusChanged
                                ? `The modified gas costs caused this transaction to follow a different execution path, changing its outcome from ${tx.originalStatus === 'success' ? 'success' : 'failure'} to ${tx.simulatedStatus === 'success' ? 'success' : 'failure'}.`
                                : hasErrors && tx.originalErrors.length !== tx.simulatedErrors.length
                                  ? 'The modified gas costs caused this transaction to hit different internal call errors. While the final outcome stayed the same, the execution path diverged \u2014 some internal calls that previously succeeded now fail, or vice versa.'
                                  : 'The modified gas costs caused opcodes to execute a different number of times, meaning the transaction took a different code path. The final outcome was unchanged.'
                              : 'This transaction executed identically under both gas schedules \u2014 same opcode counts, same call results, same outcome.'
                          }
                        >
                          {tx.diverged ? (
                            <span className="cursor-help text-warning underline decoration-warning-30 decoration-dotted underline-offset-2">
                              Yes
                            </span>
                          ) : (
                            <span className="cursor-help text-muted underline decoration-border decoration-dotted underline-offset-2">
                              No
                            </span>
                          )}
                        </Tooltip>
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted">Gas Impact</dt>
                      <dd
                        className={clsx(
                          'mt-1 font-mono text-sm font-semibold tabular-nums',
                          getDeltaColor(tx.deltaPercent)
                        )}
                      >
                        {tx.deltaPercent > 0 ? '+' : tx.deltaPercent < 0 ? '\u2212' : ''}
                        {formatGas(absDelta)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-muted">Call Errors</dt>
                      <dd className="mt-1 text-sm font-semibold">
                        {hasErrors ? (
                          <span className="text-danger">
                            {tx.originalErrors.length} &rarr; {tx.simulatedErrors.length}
                          </span>
                        ) : (
                          <span className="text-muted">None</span>
                        )}
                      </dd>
                    </div>
                  </dl>

                  {/* Pre-execution error (e.g. intrinsic gas too low) */}
                  {hasPreExecError && (
                    <Alert
                      variant="error"
                      title="Pre-execution error"
                      description={
                        onEnableMaxGasLimit ? (
                          <div>
                            <div>{tx.error}</div>
                            <button
                              type="button"
                              onClick={onEnableMaxGasLimit}
                              className="mt-1 underline hover:no-underline"
                            >
                              Try with max gas limit enabled?
                            </button>
                          </div>
                        ) : (
                          tx.error
                        )
                      }
                      className="mt-3"
                    />
                  )}

                  {/* Error cards (if any) */}
                  {hasErrors && (
                    <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
                      <ErrorCard label="Original" errors={tx.originalErrors} variant="original" />
                      <ErrorCard label="Simulated" errors={tx.simulatedErrors} variant="simulated" />
                    </div>
                  )}

                  {/* Action links */}
                  <div className="mt-3 flex items-center gap-3 border-t border-border-20 pt-3">
                    <Link
                      to="/ethereum/execution/gas-profiler/tx/$txHash"
                      params={{ txHash: tx.hash }}
                      search={{ block: blockNumber }}
                      className="rounded-sm bg-primary-10 px-3 py-1.5 text-xs font-medium text-primary transition-colors hover:bg-primary-20"
                    >
                      View tx details &rarr;
                    </Link>
                    <div className="ml-auto">
                      <ExplorerLinks
                        etherscan={{
                          href: `${getEtherscanBaseUrl(currentNetwork?.name)}/tx/${tx.hash}`,
                          title: 'View tx on Etherscan',
                        }}
                        tenderly={
                          isMainnet(currentNetwork?.name)
                            ? { href: `https://dashboard.tenderly.co/tx/1/${tx.hash}`, title: 'View tx on Tenderly' }
                            : undefined
                        }
                        phalcon={
                          isMainnet(currentNetwork?.name)
                            ? {
                                href: `https://phalcon.blocksec.com/explorer/tx/eth/${tx.hash}`,
                                title: 'View tx on Phalcon',
                              }
                            : undefined
                        }
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {filteredAndSorted.length === 0 ? (
        <div className="py-12 text-center text-sm text-muted">No transactions match these filters</div>
      ) : (
        <ListPagination
          className="mt-2"
          pageIndex={pageIndex}
          pageSize={pageSize}
          totalRows={filteredAndSorted.length}
          onChange={(nextPage, nextSize) =>
            update(
              {},
              nextSize !== pageSize
                ? { txPageSize: nextSize === DEFAULT_SIM_TX_PAGE_SIZE ? undefined : nextSize }
                : { txPage: nextPage || undefined }
            )
          }
        />
      )}
    </div>
  );
}

// ============================================================================
// MAIN COMPONENT
// ============================================================================

export function BlockSimulationResultsV2({
  result,
  modifiedParams,
  onEnableMaxGasLimit,
  className,
}: BlockSimulationResultsV2Props): JSX.Element {
  const { currentNetwork } = useNetwork();

  // Overall gas delta
  const overallDelta = useMemo(() => {
    if (result.original.gasUsed === 0) return 0;
    return ((result.simulated.gasUsed - result.original.gasUsed) / result.original.gasUsed) * 100;
  }, [result.original.gasUsed, result.simulated.gasUsed]);

  // Divergence summary
  const divergenceSummary = useMemo(() => {
    const divergedCount = result.transactions.filter(tx => tx.diverged).length;
    const statusChanges = result.transactions.filter(tx => tx.originalStatus !== tx.simulatedStatus).length;
    const totalOriginalReverts = result.transactions.reduce((sum, tx) => sum + tx.originalReverts, 0);
    const totalSimulatedReverts = result.transactions.reduce((sum, tx) => sum + tx.simulatedReverts, 0);
    return {
      divergedCount,
      statusChanges,
      totalOriginalReverts,
      totalSimulatedReverts,
      additionalReverts: totalSimulatedReverts - totalOriginalReverts,
    };
  }, [result.transactions]);

  // Opcode data with categories
  const { categoryData, maxGas } = useMemo(() => {
    const opcodes: OpcodeRowData[] = Object.entries(result.opcodeBreakdown)
      .map(([opcode, summary]: [string, OpcodeSummary]) => {
        const delta =
          summary.originalGas > 0
            ? ((summary.simulatedGas - summary.originalGas) / summary.originalGas) * 100
            : summary.simulatedGas > 0
              ? 100
              : 0;
        const category = getOpcodeCategory(opcode);
        return {
          opcode,
          category,
          categoryColor: CATEGORY_COLORS[category] || DATA_COLORS.slate,
          originalCount: summary.originalCount,
          simulatedCount: summary.simulatedCount,
          originalGas: summary.originalGas,
          simulatedGas: summary.simulatedGas,
          delta,
          absDelta: Math.abs(summary.simulatedGas - summary.originalGas),
        };
      })
      .filter(o => o.originalGas > 0 || o.simulatedGas > 0);

    const maxGas = Math.max(...opcodes.map(o => Math.max(o.originalGas, o.simulatedGas)), 1);

    // Group by category
    const catMap = new Map<
      string,
      { name: string; color: string; totalOriginal: number; totalSimulated: number; opcodes: OpcodeRowData[] }
    >();
    for (const op of opcodes) {
      const existing = catMap.get(op.category);
      if (existing) {
        existing.totalOriginal += op.originalGas;
        existing.totalSimulated += op.simulatedGas;
        existing.opcodes.push(op);
      } else {
        catMap.set(op.category, {
          name: op.category,
          color: op.categoryColor,
          totalOriginal: op.originalGas,
          totalSimulated: op.simulatedGas,
          opcodes: [op],
        });
      }
    }

    const categories: CategoryGroup[] = Array.from(catMap.values())
      .map(cat => ({
        ...cat,
        delta: cat.totalOriginal > 0 ? ((cat.totalSimulated - cat.totalOriginal) / cat.totalOriginal) * 100 : 0,
      }))
      .sort((a, b) => Math.max(b.totalSimulated, b.totalOriginal) - Math.max(a.totalSimulated, a.totalOriginal));

    // Sort opcodes within each category by absolute delta
    for (const cat of categories) {
      cat.opcodes.sort((a, b) => b.absDelta - a.absDelta);
    }

    return { categoryData: categories, maxGas };
  }, [result.opcodeBreakdown]);

  return (
    <div className={clsx(className)}>
      <TabGroup>
        <div className="flex items-center justify-between gap-4 border-b border-border">
          <ScrollableTabs className="border-b-0">
            <Tab>Summary</Tab>
            <Tab>Gas Breakdown</Tab>
            <Tab>Transactions</Tab>
          </ScrollableTabs>
          <div className="pb-2">
            <ExplorerLinks
              etherscan={{
                href: `${getEtherscanBaseUrl(currentNetwork?.name)}/block/${result.blockNumber}`,
                title: 'View block on Etherscan',
              }}
              tenderly={
                isMainnet(currentNetwork?.name)
                  ? {
                      href: `https://dashboard.tenderly.co/block/1/${result.blockNumber}/txs`,
                      title: 'View block on Tenderly',
                    }
                  : undefined
              }
            />
          </div>
        </div>

        <TabPanels className="mt-6">
          {/* ============================================================ */}
          {/* SUMMARY TAB */}
          {/* ============================================================ */}
          <TabPanel className="space-y-6">
            {/* Gas Comparison */}
            <Card className="p-4">
              <GasComparisonSection result={result} overallDelta={overallDelta} />
            </Card>

            {/* Execution Health */}
            <ExecutionHealthSection
              divergenceSummary={divergenceSummary}
              totalTransactions={result.transactions.length}
            />
          </TabPanel>

          {/* ============================================================ */}
          {/* OPCODE BREAKDOWN TAB */}
          {/* ============================================================ */}
          <TabPanel>
            {categoryData.length > 0 && (
              <OpcodeBreakdownSection categoryData={categoryData} maxGas={maxGas} modifiedParams={modifiedParams} />
            )}
          </TabPanel>

          {/* ============================================================ */}
          {/* TRANSACTIONS TAB */}
          {/* ============================================================ */}
          <TabPanel>
            <TransactionImpactView
              transactions={result.transactions}
              blockNumber={result.blockNumber}
              onEnableMaxGasLimit={onEnableMaxGasLimit}
            />
          </TabPanel>
        </TabPanels>
      </TabGroup>
    </div>
  );
}
