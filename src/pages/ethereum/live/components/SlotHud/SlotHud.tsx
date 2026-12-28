import { type JSX, type ReactNode } from 'react';
import clsx from 'clsx';
import { formatClientName } from '@/utils/graffiti';
import { ClientLogo } from '@/components/Ethereum/ClientLogo';
import { useReferenceNodes } from '@/hooks/useReferenceNodes';
import { weiToEth, weiToGwei } from '@/utils';
import type { PayloadStatus } from '@/utils/epbs';
import type { SlotHudProps } from './SlotHud.types';

const MAX_CLIENTS = 6;

function clampPct(value: number): number {
  return Math.min(100, Math.max(0, value));
}

function secs(ms: number | null): string {
  return ms !== null ? `${(ms / 1000).toFixed(2)}s` : '—';
}

/** Abbreviate a hex id (pubkey / root) to its leading bytes. */
function shortHex(hex: string | null | undefined): string {
  return hex ? `${hex.slice(0, 8)}…` : '—';
}

/** Render a count, falling back to an em-dash when absent. */
function dash(n: number, format: (x: number) => ReactNode = String): ReactNode {
  return n > 0 ? format(n) : '—';
}

/** Wei (string) → compact ETH string (e.g. "0.0089"), or null when zero/invalid. */
function formatEth(wei: string | null | undefined): string | null {
  if (!wei) return null;
  try {
    const eth = weiToEth(wei);
    if (!Number.isFinite(eth) || eth === 0) return null;
    return eth < 0.001 ? eth.toFixed(4) : eth.toFixed(3);
  } catch {
    return null;
  }
}

/** Wei (string) → gwei number, or null when absent/invalid. */
function gweiOrNull(wei: string | null | undefined): number | null {
  if (!wei) return null;
  try {
    return weiToGwei(wei);
  } catch {
    return null;
  }
}

const STATUS_META: Record<string, { label: string; cls: string }> = {
  canonical: { label: 'Proposed', cls: 'border-success-40 bg-success-10 text-success' },
  orphaned: { label: 'Orphaned', cls: 'border-warning-40 bg-warning-10 text-warning' },
  missed: { label: 'Missed', cls: 'border-danger-40 bg-danger-10 text-danger' },
};

const PAYLOAD_STATUS_META: Record<PayloadStatus, { label: string; cls: string }> = {
  payload_present: { label: 'Present', cls: 'border-success-40 bg-success-10 text-success' },
  payload_late: { label: 'Late', cls: 'border-warning-40 bg-warning-10 text-warning' },
  payload_withheld: { label: 'Withheld', cls: 'border-danger-40 bg-danger-10 text-danger' },
  pending: { label: 'Pending', cls: 'border-border bg-surface text-muted' },
};

/** Fades content in once its data is active on the slot replay timeline. */
function Fade({
  active,
  className,
  children,
}: {
  active: boolean;
  className?: string;
  children: ReactNode;
}): JSX.Element {
  return (
    <div className={clsx('transition-opacity duration-700 ease-out', active ? 'opacity-100' : 'opacity-0', className)}>
      {children}
    </div>
  );
}

/** A dense section: a topic label over a tight stack of stats. */
function Section({
  title,
  accessory,
  className,
  children,
}: {
  title: string;
  accessory?: ReactNode;
  className?: string;
  children: ReactNode;
}): JSX.Element {
  return (
    <div
      className={clsx('flex min-w-0 flex-col gap-1 border-l border-border px-3 first:border-l-0 first:pl-0', className)}
    >
      <div className="flex h-3.5 items-center gap-2">
        <span className="truncate text-xs/4 font-medium text-foreground">{title}</span>
        {accessory}
      </div>
      {children}
    </div>
  );
}

/** A single label → value line within a section. `title` shows the full value on hover when truncated. */
function Row({ k, v, tone, title }: { k: string; v: ReactNode; tone?: string; title?: string }): JSX.Element {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <span className="shrink-0 text-2xs/3 text-muted">{k}</span>
      <span
        title={title}
        className={clsx('truncate font-mono text-2xs/3 font-semibold tabular-nums', tone ?? 'text-foreground')}
      >
        {v}
      </span>
    </div>
  );
}

/**
 * SlotHud — a live dashboard strip of dense xatu-cbt sections for the consensus
 * Live page: the EL-client validation race (engine_newPayload, 7870 reference
 * nodes where the network has any), block propagation, attestation timing, the MEV outcome and auction
 * depth, the execution payload and block status. Each section's data fades in
 * as it becomes active on the slot replay timeline.
 */
export function SlotHud({
  currentTime,
  clientValidation,
  proposerEntity,
  propagationMinMs,
  propagationP50Ms,
  propagationP90Ms,
  propagationMaxMs,
  propagationNodeCount,
  attestationFirstMs,
  attestationPeakMs,
  attestationExpected,
  blockDetails,
  auctionBuilders,
  auctionRelays,
  auctionBids,
  auctionTopRelay,
  auctionTopBidWei,
  epbs,
  blobCount,
  dataColumnBlobCount,
  className,
}: SlotHudProps): JSX.Element {
  const { hasReferenceNodes } = useReferenceNodes();

  // Reveal data only once the block has actually been seen on the network.
  const blockActive = propagationMinMs !== null && currentTime >= propagationMinMs;

  const clients = clientValidation.slice(0, MAX_CLIENTS);
  const bd = blockDetails;

  const gasPct = bd?.gasUsed && bd?.gasLimit ? clampPct((bd.gasUsed / bd.gasLimit) * 100) : null;
  const gasUsedM = bd?.gasUsed != null ? `${(bd.gasUsed / 1e6).toFixed(1)}M` : null;
  const baseGwei = gweiOrNull(bd?.baseFeePerGas);
  const mevEth = formatEth(bd?.mevValue);
  const topBidEth = formatEth(auctionTopBidWei);
  const epbsTopBidEth = formatEth(epbs?.topBidWei);
  // Reveal the payload columns as the live clock crosses the envelope arrival.
  const payloadActive = epbs?.payloadFirstSeenMs != null && currentTime >= epbs.payloadFirstSeenMs;
  const payloadStatusMeta = epbs ? PAYLOAD_STATUS_META[epbs.status] : null;
  const blobs = dataColumnBlobCount || blobCount;
  const statusMeta = bd?.status ? STATUS_META[bd.status] : null;
  const blockType = bd ? (mevEth ? 'mev-boost' : 'self-built') : null;

  return (
    <div className={clsx('flex h-24 w-full items-stretch', className)}>
      {/* Validation race — 7870 reference nodes, or every node where the network has none */}
      <Section title={hasReferenceNodes ? 'Validation / 7870' : 'Validation'} className="flex-share-13">
        <div className="flex flex-col gap-px">
          {clients.map((row, i) => (
            <Fade
              key={row.client}
              active={propagationMinMs !== null && currentTime >= propagationMinMs + row.medianMs}
              className="flex items-center gap-1.5"
            >
              <ClientLogo client={row.client} size={11} noLink />
              <span
                title={row.client}
                className={clsx('flex-1 truncate text-2xs/3', i === 0 ? 'text-foreground' : 'text-muted')}
              >
                {formatClientName(row.client === 'go-ethereum' ? 'geth' : row.client)}
              </span>
              <span
                className={clsx(
                  'shrink-0 font-mono text-2xs/3 tabular-nums',
                  i === 0 ? 'font-semibold text-primary' : 'text-muted'
                )}
              >
                {row.medianMs}ms
              </span>
            </Fade>
          ))}
        </div>
      </Section>

      {/* Propagation across the sentry network */}
      <Section title="Propagation" className="flex-1">
        <Fade active={blockActive} className="flex flex-col gap-px">
          <Row k="First" v={secs(propagationMinMs)} />
          <Row k="P50" v={secs(propagationP50Ms)} />
          <Row k="P90" v={secs(propagationP90Ms)} tone="text-primary" />
          <Row k="Max" v={secs(propagationMaxMs)} />
          <Row k="Xatu nodes" v={dash(propagationNodeCount)} />
        </Fade>
      </Section>

      {/* Attestation arrival timing */}
      <Section title="Attestation" className="flex-1">
        <Fade active={blockActive} className="flex flex-col gap-px">
          <Row k="First" v={secs(attestationFirstMs)} />
          <Row k="Peak" v={secs(attestationPeakMs)} />
          <Row k="Expected" v={dash(attestationExpected, n => n.toLocaleString())} />
        </Fade>
      </Section>

      {/* Payload lifecycle (gloas) or relay-era MEV outcome */}
      {epbs ? (
        <Section
          title="Payload"
          className="flex-1"
          accessory={
            payloadStatusMeta ? (
              <Fade active={payloadActive || epbs.ptcVotesSeen > 0} className="ml-auto">
                <span
                  className={clsx(
                    'inline-block rounded-xs border px-1.5 py-0 text-2xs/3 font-medium',
                    payloadStatusMeta.cls
                  )}
                >
                  {payloadStatusMeta.label}
                </span>
              </Fade>
            ) : undefined
          }
        >
          <Fade active={payloadActive} className="flex flex-col gap-px">
            <Row k="Reveal" v={secs(epbs.payloadFirstSeenMs)} tone="text-primary" />
            <Row k="P50" v={secs(epbs.payloadP50Ms)} />
            <Row k="Xatu nodes" v={dash(epbs.payloadNodeCount)} />
            <Row k="Builder" v={epbs.builderIndex != null ? `#${epbs.builderIndex}` : '—'} />
            <Row
              k="PTC"
              v={epbs.ptcVotesSeen > 0 ? `${epbs.ptcPresentVotes}/${epbs.ptcVotesSeen}` : '—'}
              tone={
                epbs.ptcVotesSeen === 0
                  ? 'text-foreground'
                  : epbs.ptcPresentVotes * 2 >= epbs.ptcVotesSeen
                    ? 'text-success'
                    : 'text-danger'
              }
            />
          </Fade>
        </Section>
      ) : (
        <Section title="MEV" className="flex-1">
          <Fade active={blockActive} className="flex flex-col gap-px">
            <Row k="Value" v={mevEth ? `${mevEth} Ξ` : '—'} tone={mevEth ? 'text-foreground' : 'text-muted'} />
            <Row k="Via" v={bd?.mevRelays?.[0] ?? '—'} title={bd?.mevRelays?.join(', ') || undefined} />
            <Row k="Builder" v={shortHex(bd?.builderPubkey)} title={bd?.builderPubkey ?? undefined} />
            <Row k="Type" v={blockType ?? '—'} />
          </Fade>
        </Section>
      )}

      {/* Auction depth: on-chain builder bids (gloas) or relay bids */}
      {epbs ? (
        <Section title="Auction" className="flex-1">
          <div className="flex flex-col gap-px">
            <Row k="Builders" v={dash(epbs.bidBuilders)} />
            <Row k="Bids" v={dash(epbs.bidCount, n => n.toLocaleString())} />
            <Row
              k="Best"
              v={epbsTopBidEth ? `${epbsTopBidEth} Ξ` : '—'}
              tone={epbsTopBidEth ? 'text-foreground' : undefined}
            />
            <Row
              k="First"
              v={epbs.firstBidMs != null ? secs(epbs.firstBidMs) : '—'}
              tone={epbs.firstBidMs != null && epbs.firstBidMs < 0 ? 'text-primary' : undefined}
              title={
                epbs.firstBidMs != null && epbs.firstBidMs < 0 ? 'First bid arrived before the slot started' : undefined
              }
            />
          </div>
        </Section>
      ) : (
        <Section title="Auction" className="flex-1">
          <Fade active={blockActive} className="flex flex-col gap-px">
            <Row k="Builders" v={dash(auctionBuilders)} />
            <Row k="Relays" v={dash(auctionRelays)} />
            <Row k="Bids" v={dash(auctionBids, n => n.toLocaleString())} />
            <Row k="Best" v={topBidEth ? `${topBidEth} Ξ` : '—'} tone={topBidEth ? 'text-foreground' : undefined} />
            <Row k="Top" v={auctionTopRelay ?? '—'} title={auctionTopRelay ?? undefined} />
          </Fade>
        </Section>
      )}

      {/* Execution payload. On gloas the beacon block carries no payload, so
          the CL-sourced execution fields arrive zero-filled — show only what
          is real at the head of the chain. */}
      <Section title="Execution" className="flex-1">
        <Fade active={blockActive} className="flex flex-col gap-px">
          {epbs ? (
            <Row k="Blobs" v={dash(blobs)} />
          ) : (
            <>
              <Row k="Txns" v={bd?.transactionCount != null ? bd.transactionCount.toLocaleString() : '—'} />
              <Row k="Gas" v={gasPct !== null ? `${gasPct.toFixed(0)}%` : '—'} />
              <Row k="Used" v={gasUsedM ?? '—'} />
              <Row k="Base" v={baseGwei !== null ? `${baseGwei.toFixed(2)} gw` : '—'} />
              <Row k="Block" v={bd?.executionBlockNumber != null ? bd.executionBlockNumber.toLocaleString() : '—'} />
              <Row k="Blobs" v={dash(blobs)} />
            </>
          )}
        </Fade>
      </Section>

      {/* Block */}
      <Section
        title="Block"
        className="flex-share-9"
        accessory={
          statusMeta ? (
            <Fade active={blockActive} className="ml-auto">
              <span
                className={clsx('inline-block rounded-xs border px-1.5 py-0 text-2xs/3 font-medium', statusMeta.cls)}
              >
                {statusMeta.label}
              </span>
            </Fade>
          ) : undefined
        }
      >
        <Fade active={blockActive} className="flex flex-col gap-px">
          <Row k="Fork" v={bd?.blockVersion || '—'} />
          <Row
            k="Proposer"
            v={proposerEntity ?? (bd?.proposerIndex != null ? `#${bd.proposerIndex}` : '—')}
            tone={proposerEntity ? 'text-foreground' : 'text-muted'}
            title={proposerEntity ?? (bd?.proposerIndex != null ? `Validator #${bd.proposerIndex}` : undefined)}
          />
          <Row k="Root" v={shortHex(bd?.blockRoot)} title={bd?.blockRoot ?? undefined} />
          <Row
            k="On time"
            v={bd?.wasOnTime === undefined ? '—' : bd.wasOnTime ? 'yes' : 'no'}
            tone={bd?.wasOnTime === undefined ? 'text-foreground' : bd.wasOnTime ? 'text-success' : 'text-warning'}
          />
        </Fade>
      </Section>
    </div>
  );
}
