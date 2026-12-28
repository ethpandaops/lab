import type { JSX, ReactNode } from 'react';
import { clsx } from 'clsx';
import { ClockIcon, XCircleIcon, BeakerIcon, FireIcon, QueueListIcon } from '@heroicons/react/24/outline';
import { ClientLogo } from '@/components/Ethereum/ClientLogo';
import { ButtonGroup } from '@/components/Elements/ButtonGroup';
import type { FilterValues, PayloadsOrder } from '@/pages/ethereum/execution/payloads/IndexPage.types';
import { DEFAULT_DURATION_MIN } from '@/pages/ethereum/execution/payloads/IndexPage.types';

/**
 * Quick filter preset definition
 */
type QuickFilterPreset = {
  id: string;
  label: string;
  description?: string;
  icon: JSX.Element;
  filters: Partial<FilterValues>;
  disabled?: boolean;
};

/**
 * EL Client filter definition
 */
type ClientFilter = {
  id: string;
  name: string;
  value: string;
};

/**
 * Check if a preset is currently active based on current filters
 */
function isPresetActive(preset: QuickFilterPreset, currentFilters: FilterValues): boolean {
  const presetFilters = preset.filters;

  if (presetFilters.durationMin !== undefined) {
    const currentDuration = currentFilters.durationMin ?? DEFAULT_DURATION_MIN;
    if (currentDuration !== presetFilters.durationMin) return false;
  }

  if (presetFilters.status !== undefined) {
    if (currentFilters.status !== presetFilters.status) return false;
  }

  if (presetFilters.gasUsedMin !== undefined) {
    if (currentFilters.gasUsedMin !== presetFilters.gasUsedMin) return false;
  }

  if (presetFilters.txCountMin !== undefined) {
    if (currentFilters.txCountMin !== presetFilters.txCountMin) return false;
  }

  return true;
}

/** Share of the gas limit from which a block counts as high gas */
const HIGH_GAS_SHARE = 5 / 6;

/** The gas preset is disabled until the gas limit is known */
const quickFilterPresets = (gasLimit?: number, gasLimitUnavailable?: boolean): QuickFilterPreset[] => {
  const highGasM = gasLimit && Math.round((gasLimit * HIGH_GAS_SHARE) / 1_000_000);
  return [
    {
      id: 'slow-500ms',
      label: '500ms+',
      icon: <ClockIcon className="size-4 text-warning" />,
      filters: { durationMin: 500 },
    },
    {
      id: 'slow-1s',
      label: '1s+',
      icon: <ClockIcon className="size-4 text-danger" />,
      filters: { durationMin: 1000 },
    },
    {
      id: 'failures',
      label: 'Failures',
      description: 'INVALID or ERROR status only',
      icon: <XCircleIcon className="size-4 text-danger" />,
      filters: { status: 'INVALID,ERROR' },
    },
    {
      id: 'high-gas',
      label: highGasM ? `${highGasM}M+ Gas` : gasLimitUnavailable ? 'Gas limit unavailable' : 'High Gas',
      icon: <FireIcon className="size-4 text-muted" />,
      filters: { gasUsedMin: highGasM && highGasM * 1_000_000 },
      disabled: !highGasM,
    },
    {
      id: 'many-txs',
      label: '300+ Txs',
      icon: <QueueListIcon className="size-4 text-muted" />,
      filters: { txCountMin: 300 },
    },
  ];
};

const ORDERS: { id: PayloadsOrder; label: string }[] = [
  { id: 'newest', label: 'Newest' },
  { id: 'slowest', label: 'Slowest' },
];

function chipClassName(isActive: boolean): string {
  return clsx(
    'inline-flex shrink-0 items-center gap-1.5 rounded-sm border px-2 py-1 text-xs font-medium transition-colors',
    isActive
      ? 'border-primary bg-primary-10 text-primary'
      : 'border-border bg-surface text-foreground hover:border-primary-40'
  );
}

function Separator(): JSX.Element {
  return <div className="h-5 w-px shrink-0 bg-border" />;
}

const EL_CLIENTS: ClientFilter[] = [
  { id: 'geth', name: 'Geth', value: 'go-ethereum' },
  { id: 'nethermind', name: 'Nethermind', value: 'Nethermind' },
  { id: 'besu', name: 'Besu', value: 'Besu' },
  { id: 'erigon', name: 'Erigon', value: 'erigon' },
  { id: 'reth', name: 'Reth', value: 'Reth' },
  { id: 'ethrex', name: 'Ethrex', value: 'ethrex' },
];

type QuickFiltersProps = {
  currentFilters: FilterValues;
  onApplyPreset: (filters: Partial<FilterValues>) => void;
  onClearFilters: () => void;
  /** The active view, or none while a column sort is applied */
  order?: PayloadsOrder;
  onOrderChange: (order: PayloadsOrder) => void;
  /** The network's gas limit, which sets the high gas preset */
  gasLimit?: number;
  /** The gas limit could not be read, so the high gas preset says so */
  gasLimitUnavailable?: boolean;
  /** Whether the network has reference nodes; without any, the filter for them is off by default and says so */
  hasReferenceNodes: boolean;
  /** Still finding out whether it has any, so the filter for them waits unless the reader has set it */
  referenceNodesLoading?: boolean;
  /** Rendered at the end of the toolbar, such as the filter panel's button */
  children?: ReactNode;
};

/**
 * One toolbar for the view, quick filters, clients and reference nodes. It wraps on wide screens and scrolls
 * sideways on phones.
 */
export function QuickFilters({
  currentFilters,
  onApplyPreset,
  onClearFilters,
  order,
  onOrderChange,
  gasLimit,
  gasLimitUnavailable,
  hasReferenceNodes,
  referenceNodesLoading = false,
  children,
}: QuickFiltersProps): JSX.Element {
  const handlePresetClick = (preset: QuickFilterPreset): void => {
    if (isPresetActive(preset, currentFilters)) {
      onClearFilters();
    } else {
      onApplyPreset(preset.filters);
    }
  };

  const handleClientClick = (client: ClientFilter): void => {
    const currentClients = currentFilters.elClient?.split(',') ?? [];
    const isSelected = currentClients.includes(client.value);

    if (isSelected) {
      const newClients = currentClients.filter(c => c !== client.value);
      onApplyPreset({ elClient: newClients.length > 0 ? newClients.join(',') : undefined });
    } else {
      const newClients = [...currentClients, client.value];
      onApplyPreset({ elClient: newClients.join(',') });
    }
  };

  const isClientSelected = (client: ClientFilter): boolean => {
    const currentClients = currentFilters.elClient?.split(',') ?? [];
    return currentClients.includes(client.value);
  };

  const isReferenceNodesActive = currentFilters.referenceNodes ?? (hasReferenceNodes && !referenceNodesLoading);
  const isReferenceNodesUndecided = referenceNodesLoading && currentFilters.referenceNodes === undefined;

  const handleReferenceNodesToggle = (): void => {
    onApplyPreset({ referenceNodes: !isReferenceNodesActive });
  };

  return (
    <div className="-mx-1 flex items-center gap-1.5 overflow-x-auto px-1 sm:flex-wrap sm:gap-y-2">
      <ButtonGroup className="shrink-0">
        {ORDERS.map(({ id, label }) => (
          <button
            key={id}
            type="button"
            aria-pressed={order === id}
            onClick={() => onOrderChange(id)}
            className={clsx(chipClassName(order === id), order === id && 'relative z-10')}
          >
            {label}
          </button>
        ))}
      </ButtonGroup>

      <Separator />
      {quickFilterPresets(gasLimit, gasLimitUnavailable).map(preset => (
        <button
          key={preset.id}
          type="button"
          onClick={() => handlePresetClick(preset)}
          title={preset.description}
          disabled={preset.disabled}
          className={clsx(
            chipClassName(!preset.disabled && isPresetActive(preset, currentFilters)),
            'disabled:cursor-not-allowed disabled:opacity-50'
          )}
        >
          {preset.icon}
          <span>{preset.label}</span>
        </button>
      ))}

      <Separator />
      {EL_CLIENTS.map(client => (
        <button
          key={client.id}
          type="button"
          onClick={() => handleClientClick(client)}
          title={`Filter by ${client.name}`}
          className={chipClassName(isClientSelected(client))}
        >
          <ClientLogo client={client.id} size={14} noLink />
          <span>{client.name}</span>
        </button>
      ))}

      <Separator />
      <button
        type="button"
        onClick={handleReferenceNodesToggle}
        title={isReferenceNodesActive ? 'Showing EIP-7870 reference Xatu nodes only' : 'Showing all Xatu nodes'}
        disabled={isReferenceNodesUndecided || (!hasReferenceNodes && !isReferenceNodesActive)}
        className={clsx(chipClassName(isReferenceNodesActive), 'disabled:cursor-not-allowed disabled:opacity-50')}
      >
        <BeakerIcon className="size-4" />
        <span>{hasReferenceNodes || isReferenceNodesActive ? 'Reference' : 'No reference nodes'}</span>
      </button>

      {children && (
        <>
          <Separator />
          {children}
        </>
      )}
    </div>
  );
}
