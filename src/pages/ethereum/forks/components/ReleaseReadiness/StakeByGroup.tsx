import { useMemo, type JSX } from 'react';
import { Alert } from '@/components/Feedback/Alert';
import { Card } from '@/components/Layout/Card';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import type { VersionCount } from '@/pages/ethereum/clients/utils/client-versions';
import { useStakeGroups } from '@/pages/ethereum/forks/hooks/useStakeGroups';
import type { RequiredRelease, StakeCounted } from '@/pages/ethereum/forks/utils/required-releases';
import { StakalyticsCredit } from '@/pages/ethereum/entities/components/StakalyticsCredit';
import { NAMED_OPERATORS, type GroupedBy } from '@/pages/ethereum/forks/utils/stake-groups';
import { normalizeClientName } from '@/utils/ethereum';
import { formatClientName } from '@/utils/graffiti';
import { ChoiceSwitch } from './ChoiceSwitch';
import { SquareKey, StakeSquares } from './StakeSquares';
import { STATES } from './states';
import { VersionLink } from './VersionLink';

const OPTIONS = [
  { value: 'operator', label: 'By operator' },
  { value: 'client', label: 'By client' },
] as const;

/** Squares by operator name no client */
const NONE: ReadonlySet<string> = new Set();

/** Versions the squares don't show, and where the list of required ones is */
function VersionNotes({ release, seen }: { release: RequiredRelease; seen: ReadonlySet<string> }): JSX.Element {
  const pending = (release.pendingClients ?? []).map(formatClientName);
  const unseen = Object.entries(release.minVersions).filter(([client]) => !seen.has(client));
  return (
    <>
      {unseen.length > 0 && (
        <span>
          Needed:{' '}
          {unseen.map(([client, version], i) => (
            <span key={client}>
              {i > 0 && ', '}
              <span className="whitespace-nowrap">
                {formatClientName(client)} <VersionLink client={client} version={version} />
              </span>
            </span>
          ))}
        </span>
      )}
      <span>
        {['Latest versions', ...pending].join(', ')}: see{' '}
        <a
          href={release.versionList.href}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-foreground underline decoration-foreground-25 underline-offset-4 hover:decoration-foreground"
        >
          {release.versionList.label}
        </a>
      </span>
    </>
  );
}

/**
 * The last hours' blocks by the client that made them or by who runs it, split by whether it is updated. Without blocks
 * it still names the version each client needs.
 */
export function StakeByGroup({
  release,
  to,
  clientBlocks,
  isLoading,
  by: chosen,
  onByChange,
  stake,
}: {
  release: RequiredRelease;
  /** The end of the window (unix seconds) */
  to: number;
  /** Its blocks by client, when there are any */
  clientBlocks: VersionCount[] | undefined;
  isLoading: boolean;
  /** What the reader chose, if anything */
  by: GroupedBy | undefined;
  onByChange: (by: GroupedBy) => void;
  stake: StakeCounted;
}): JSX.Element {
  const squares = useStakeGroups(release, to, clientBlocks, chosen, stake);
  const { by } = squares;
  const seen = useMemo(() => new Set(clientBlocks?.map(row => normalizeClientName(row.client ?? ''))), [clientBlocks]);
  const hasSquares = isLoading || !!clientBlocks;
  const isOperator = by === 'operator' && hasSquares;
  return (
    <Card
      header={
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <h2 className="text-sm/6 font-semibold text-foreground max-sm:grow">
            {hasSquares ? 'Updated stake' : 'Versions needed'}
          </h2>
          {hasSquares && (
            <>
              <ChoiceSwitch label="Updated stake" options={OPTIONS} value={by} onChange={onByChange} compact />
              <ul className="flex flex-wrap gap-x-3 text-xs/5 text-foreground-70 sm:gap-x-4 md:ml-auto">
                {STATES.filter(({ state }) => stake === 'all' || state !== 'unknown').map(({ state, label }) => (
                  <li key={state} className="flex items-center gap-1.5">
                    <SquareKey state={state} />
                    {label}
                  </li>
                ))}
                <li>% of stake</li>
              </ul>
            </>
          )}
        </div>
      }
      footer={
        <div className="flex flex-wrap gap-x-5 text-xs/5 text-foreground-70">
          {isOperator && (
            <>
              <span>The {NAMED_OPERATORS} largest. Pools like Lido count under their operators.</span>
              <StakalyticsCredit neutral>. Some are inferred.</StakalyticsCredit>
            </>
          )}
          <VersionNotes release={release} seen={isOperator ? NONE : seen} />
        </div>
      }
    >
      {isLoading || (isOperator && squares.isLoading) ? (
        <LoadingContainer className="h-52 w-full rounded-sm" />
      ) : isOperator && squares.hasFailed ? (
        <Alert
          variant="error"
          title="Couldn't load operators"
          actions={[{ label: 'Try again', onClick: squares.retry }]}
          className="w-full"
        />
      ) : (
        clientBlocks && (
          <StakeSquares
            blocks={squares.blocks}
            groups={squares.groups}
            by={by}
            stake={stake}
            operatorName={squares.operatorName}
            minVersions={release.minVersions}
          />
        )
      )}
    </Card>
  );
}
