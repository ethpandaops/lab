import { useMemo, type JSX } from 'react';
import { Alert } from '@/components/Feedback/Alert';
import { Card } from '@/components/Layout/Card';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import type { VersionCount } from '@/pages/ethereum/clients/utils/client-versions';
import { useStakeGroups } from '@/pages/ethereum/forks/hooks/useStakeGroups';
import {
  BLOCK_WINDOW_HOURS,
  totalCount,
  type RequiredRelease,
  type StakeCounted,
} from '@/pages/ethereum/forks/utils/required-releases';
import { StakalyticsCredit } from '@/pages/ethereum/entities/components/StakalyticsCredit';
import { NAMED_OPERATORS, type GroupedBy, type StakeGroup } from '@/pages/ethereum/forks/utils/stake-groups';
import { normalizeClientName } from '@/utils/ethereum';
import { formatClientName } from '@/utils/graffiti';
import { ChoiceSwitch } from './ChoiceSwitch';
import { blocksScene } from './noteScenes';
import { OutLink, PanelNote } from './PanelNote';
import { chancePoints, wholeShare } from './shares';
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
        <OutLink href={release.versionList.href}>{release.versionList.label}</OutLink>
      </span>
    </>
  );
}

/** How a group's shares come about, worked through for the largest one that is partly updated */
function SquaresNote({
  release,
  groups,
  blocks,
  by,
  stake,
}: {
  release: RequiredRelease;
  groups: StakeGroup[];
  /** Blocks of all groups */
  blocks: number;
  by: GroupedBy;
  stake: StakeCounted;
}): JSX.Element | null {
  const example =
    groups.find(({ id, counts }) => id !== undefined && counts.updated > 0 && counts.updated < totalCount(counts)) ??
    groups.find(({ counts }) => totalCount(counts) > 0);
  if (!example) return null;
  const { counts, all } = example;
  const total = totalCount(counts);
  const result = wholeShare(counts, 'updated');
  const points = Math.round(chancePoints(counts));
  const isKnown = stake === 'known';
  const isOperator = by === 'operator';
  return (
    <PanelNote
      about="each group"
      scene={blocksScene({ counts: all, isGroup: true, isKnown, result })}
      steps={[
        {
          key: 'take',
          text: `Take the same ${BLOCK_WINDOW_HOURS} hours of Mainnet blocks: ${blocks.toLocaleString('en-US')}${isKnown ? '' : ', a square each'}.`,
        },
        {
          key: 'keep',
          text: isOperator ? (
            <>
              Keep those whose validator one operator runs, by{' '}
              <OutLink href="https://pintail.xyz/staking">Stakalytics</OutLink> labels. Some are inferred.
            </>
          ) : (
            'Keep those whose graffiti names one client.'
          ),
        },
        {
          key: 'compare',
          text: (
            <>
              Compare each version with the{' '}
              <OutLink href={release.versionList.href}>{release.versionList.label}</OutLink>: updated, not updated, or
              can&apos;t tell.
            </>
          ),
        },
        {
          key: 'divide',
          text: `${isKnown ? "Leave out can't tell, then divide" : 'Divide'}: for one ${by} here, ${counts.updated} of ${total} is ${result}.`,
        },
      ]}
      doubts={[
        ...(points > 0
          ? [
              {
                question: 'How sure is it?',
                answer: `With ${total} blocks, chance alone can move the share about ${points} points either way.`,
              },
            ]
          : []),
        {
          question: '% of stake?',
          answer: isOperator
            ? "The share under a name is its validators' stake, not its blocks."
            : 'The share under a name is its part of all these blocks.',
        },
        ...(groups.some(({ isHidden }) => isHidden)
          ? [
              {
                question: "Why can't tell?",
                answer: "Under 40% of that group's blocks have a version we can check.",
              },
            ]
          : []),
      ]}
    />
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
          <div className="flex items-center gap-1.5 max-sm:grow">
            <h2 className="text-sm/6 font-semibold text-foreground">
              {hasSquares ? 'Updated stake' : 'Versions needed'}
            </h2>
            {clientBlocks && !(isOperator && (squares.isLoading || squares.hasFailed)) && (
              <SquaresNote
                release={release}
                groups={squares.groups}
                blocks={squares.blocks.length}
                by={by}
                stake={stake}
              />
            )}
          </div>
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
