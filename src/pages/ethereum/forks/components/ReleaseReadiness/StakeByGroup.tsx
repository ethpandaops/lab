import { useMemo, type JSX } from 'react';
import { Alert } from '@/components/Feedback/Alert';
import { Card } from '@/components/Layout/Card';
import { LoadingContainer } from '@/components/Layout/LoadingContainer';
import { OutLink, PanelNote } from '@/components/Overlays/PanelNote';
import { useNetwork } from '@/hooks/useNetwork';
import type { VersionCount } from '@/pages/ethereum/clients/utils/client-versions';
import { useStakeGroups } from '@/pages/ethereum/forks/hooks/useStakeGroups';
import { useBuildUp } from '@/pages/ethereum/forks/hooks/useBuildUp';
import {
  BLOCK_WINDOW_HOURS,
  totalCount,
  type RequiredRelease,
  type StakeCounted,
  type TrendPoint,
} from '@/pages/ethereum/forks/utils/required-releases';
import { StakalyticsCredit } from '@/pages/ethereum/entities/components/StakalyticsCredit';
import {
  dayEnds,
  MIN_SHARE,
  SPLIT_OWNERS,
  type GroupedBy,
  type StakeGroup,
} from '@/pages/ethereum/forks/utils/stake-groups';
import { formatClientName } from '@/utils/graffiti';
import { BuildUpChart } from './BuildUpChart';
import { ChoiceSwitch } from '@/pages/ethereum/forks/components/ChoiceSwitch';
import { blocksScene } from './noteScenes';
import { chancePoints, wholeShare } from './shares';
import { SquareKey, StakeSquares } from './StakeSquares';
import { STATES } from './states';

const OPTIONS = [
  { value: 'operator', label: 'By operator' },
  { value: 'client', label: 'By client' },
] as const;

/** How a group's shares come about, worked through for the largest one that is partly updated */
function SquaresNote({
  release,
  groups,
  blocks,
  by,
  stake,
  networkName,
  dora,
}: {
  release: RequiredRelease;
  groups: StakeGroup[];
  /** Blocks of all groups */
  blocks: number;
  by: GroupedBy;
  stake: StakeCounted;
  networkName: string;
  /** The network's Dora, when operators have the names it gives them */
  dora: string | undefined;
}): JSX.Element | null {
  const example =
    groups.find(({ id, counts }) => id !== undefined && counts.updated > 0 && counts.updated < totalCount(counts)) ??
    groups.find(({ counts }) => totalCount(counts) > 0);
  if (!example) return null;
  const { counts, all } = example;
  const total = totalCount(counts);
  const result = wholeShare(counts, 'updated');
  const points = chancePoints(counts);
  const isKnown = stake === 'known';
  const isOperator = by === 'operator';
  return (
    <PanelNote
      about="each group"
      scene={blocksScene({ counts: all, isGroup: true, isKnown, result })}
      steps={[
        {
          key: 'take',
          text: `Take the same ${BLOCK_WINDOW_HOURS} hours of ${networkName} blocks: ${blocks.toLocaleString('en-US')}${isKnown ? '' : ', a square each'}.`,
        },
        {
          key: 'keep',
          text: !isOperator ? (
            'Keep those whose graffiti names one client.'
          ) : dora ? (
            <>
              Keep those of one operator, by the name its validators have on <OutLink href={dora}>Dora</OutLink>.
            </>
          ) : (
            <>
              Keep those of one operator or owner, by <OutLink href="https://pintail.xyz/staking">Stakalytics</OutLink>{' '}
              labels. Some are inferred.
            </>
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
          text: `${isKnown ? "Leave out can't tell, then divide" : 'Divide'}: for one ${isOperator ? 'group' : by} here, ${counts.updated} of ${total} is ${result}.`,
        },
      ]}
      doubts={[
        ...(isOperator
          ? [
              {
                question: 'Who is named?',
                answer: `Everyone with at least ${MIN_SHARE * 100}% of stake.${groups.some(({ id }) => id !== undefined && SPLIT_OWNERS.has(id)) ? ' Lido, BitMine and ether.fi count as one each, whoever runs their validators.' : ''}`,
              },
            ]
          : []),
        ...(points
          ? [
              {
                question: 'How sure is it?',
                answer: `With ${total} blocks, chance alone moves the share by about ±${points} points.`,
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
 * The last hours' blocks by the client that made them or by who runs it, split by whether it is updated, now and
 * as it built up. Nothing without blocks.
 */
export function StakeByGroup({
  release,
  to,
  clientBlocks,
  trend,
  rows,
  isToday,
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
  /** Shares over time, of the stake that counts */
  trend: TrendPoint[];
  /** The blocks the trend counts, by client */
  rows: VersionCount[];
  /** Whether the trend ends now, rather than at activation */
  isToday: boolean;
  isLoading: boolean;
  /** What the reader chose, if anything */
  by: GroupedBy | undefined;
  onByChange: (by: GroupedBy) => void;
  stake: StakeCounted;
}): JSX.Element | null {
  const { currentNetwork } = useNetwork();
  const squares = useStakeGroups(release, to, clientBlocks, chosen, stake);
  const { by } = squares;
  const days = useMemo(() => dayEnds(trend), [trend]);
  const history = useBuildUp(release, days, rows, by);
  const isOperator = by === 'operator';
  const dora = squares.isNamedByDora ? currentNetwork?.service_urls?.dora : undefined;
  if (!isLoading && !clientBlocks) return null;
  return (
    <Card
      header={
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <div className="flex items-center gap-1.5 max-sm:grow">
            <h2 className="text-sm/6 font-semibold text-foreground">Updated stake</h2>
            {clientBlocks && !(isOperator && (squares.isLoading || squares.hasFailed)) && (
              <SquaresNote
                release={release}
                groups={squares.groups}
                blocks={squares.blocks.length}
                by={by}
                stake={stake}
                networkName={currentNetwork?.display_name ?? ''}
                dora={dora}
              />
            )}
          </div>
          <ChoiceSwitch label="Updated stake" options={OPTIONS} value={by} onChange={onByChange} compact />
          <ul className="flex flex-wrap gap-x-3 text-xs/5 text-foreground-70 sm:gap-x-4 md:ml-auto">
            {STATES.filter(({ state }) => stake === 'all' || state !== 'unknown').map(({ state, label }) => (
              <li key={state} className="flex items-center gap-1.5">
                <SquareKey state={state} />
                {label}
              </li>
            ))}
            {!isOperator && <li>% of stake</li>}
          </ul>
        </div>
      }
      footer={
        isOperator &&
        !isLoading &&
        !squares.isLoading &&
        (dora ? (
          <p className="text-xs/5 text-foreground-70">
            Operator names from <OutLink href={dora}>Dora</OutLink>
          </p>
        ) : (
          <StakalyticsCredit neutral>. Some are inferred.</StakalyticsCredit>
        ))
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
          <>
            <StakeSquares
              blocks={squares.blocks}
              groups={squares.groups}
              by={by}
              stake={stake}
              operatorName={squares.operatorName}
              isOwner={squares.isOwner}
              minVersions={release.minVersions}
            />
            {history.isLoading ? (
              <LoadingContainer className="mt-6 h-80 w-full rounded-sm" />
            ) : history.error ? (
              <Alert
                variant="error"
                title="Couldn't load who updated"
                actions={[{ label: 'Try again', onClick: squares.retry }]}
                className="mt-6 w-full"
              />
            ) : (
              history.bands.length > 0 && (
                <div className="mt-6 border-t border-border pt-4">
                  <BuildUpChart
                    days={days}
                    bands={history.bands}
                    by={by}
                    isToday={isToday}
                    nameOf={isOperator ? squares.operatorName : formatClientName}
                  />
                </div>
              )
            )}
          </>
        )
      )}
    </Card>
  );
}
