import { useState, type JSX, type ReactNode } from 'react';
import clsx from 'clsx';
import { ChevronLeftIcon } from '@heroicons/react/24/outline';
import { CheckCircleIcon, MinusCircleIcon, ArrowPathIcon } from '@heroicons/react/20/solid';
import { Card } from '@/components/Layout/Card';
import { Container } from '@/components/Layout/Container';
import { Button } from '@/components/Elements/Button';
import { Timestamp } from '@/components/DataDisplay/Timestamp';
import { ClientLabel } from '@/components/Ethereum/ClientLabel';
import { SegmentedControl } from '@/components/Forms/SegmentedControl';
import { ExternalResourcesCard, ForkStatusBadge } from '@/pages/ethereum/forks/components/ForkShared';
import type { RequiredRelease } from '@/pages/ethereum/forks/utils/required-releases';
import { formatShare } from '@/utils/number';
import {
  A,
  ClientRows,
  Countdown,
  EF,
  EIP,
  FILL,
  LABEL,
  Legend,
  ORDER,
  points,
  StakeBar,
  Trend,
  useData,
  VersionLink,
  VERSIONS,
  type Data,
} from './shared';
import { MajorityPicture, RejectPicture, ShieldPicture, TogglePicture } from './Pictures';

interface Props {
  release: RequiredRelease & { epoch: number };
  at: number;
  design: string;
}

const Title = ({ children }: { children: ReactNode }): JSX.Element => (
  <h2 className="text-lg/7 font-semibold tracking-tight text-foreground">{children}</h2>
);

const Intro = ({ release }: { release: Props['release'] }): JSX.Element => (
  <div className="min-w-0">
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <h1 className="text-2xl/8 font-semibold tracking-tight text-foreground">{release.displayName}</h1>
      <ForkStatusBadge isActive={false} isCurrent={false} />
    </div>
    <p className="mt-1 max-w-xl text-sm/6 text-muted">
      From 7 January, updated nodes reject blocks that contain an attester slashing. For this to work safely, more than
      half of the stake must update.
    </p>
  </div>
);

const Goes = ({ at }: { at: number }): JSX.Element => (
  <p className="text-xs/5 text-muted">
    Starts <Timestamp timestamp={at} format="long" />
  </p>
);

const Estimate = (): JSX.Element => (
  <p className="text-xs/5 text-muted">Estimated from the client versions in blocks proposed in the last 24 hours</p>
);

const FACTS = [
  {
    picture: <RejectPicture />,
    title: 'What changes',
    text: 'Updated nodes reject any block that contains an attester slashing, and ignore attester slashings sent on their own.',
  },
  {
    picture: <ShieldPicture />,
    title: 'Why',
    text: 'A precaution. If BLS signatures were ever weakened, one forged proof could slash many honest validators at once.',
  },
  {
    picture: <TogglePicture />,
    title: 'What stays the same',
    text: 'Proposer slashings stay on, and finality needs as much stake as before. Keep slashing protection enabled.',
  },
  {
    picture: <MajorityPicture />,
    title: 'Why more than half',
    text: 'With a majority, nodes that haven’t updated still follow the same chain. Without one, updated nodes could stop following the chain.',
  },
];

function FactStrip({ cols = 'sm:grid-cols-2 xl:grid-cols-4' }: { cols?: string }): JSX.Element {
  return (
    <div className={clsx('grid gap-x-8 gap-y-6', cols)}>
      {FACTS.map(f => (
        <div key={f.title} className="flex flex-col gap-3">
          {f.picture}
          <div>
            <h3 className="text-sm/6 font-semibold text-foreground">{f.title}</h3>
            <p className="text-sm/6 text-muted">{f.text}</p>
          </div>
        </div>
      ))}
    </div>
  );
}

const ROLES = [
  { who: 'You run validators', what: 'Update your beacon node and your validator client', act: true },
  { who: 'You run a node without validators', what: 'Update your beacon node', act: true },
  { who: 'Everyone else', what: 'Nothing to do', act: false },
];

function Roles({ className = 'sm:grid-cols-3' }: { className?: string }): JSX.Element {
  return (
    <ul className={clsx('grid gap-4', className)}>
      {ROLES.map(r => (
        <li key={r.who} className="flex gap-3">
          {r.act ? (
            <ArrowPathIcon className="mt-0.5 size-5 shrink-0 text-accent" />
          ) : (
            <CheckCircleIcon className="mt-0.5 size-5 shrink-0 text-success" />
          )}
          <div>
            <div className="text-sm/6 font-medium text-foreground">{r.who}</div>
            <div className="text-sm/6 text-muted">{r.what}</div>
          </div>
        </li>
      ))}
    </ul>
  );
}

const Fine = (): JSX.Element => (
  <p className="text-xs/5 text-muted">
    Execution clients don’t need an update for this, unless yours has a built-in consensus client.
  </p>
);

function Pause(): JSX.Element {
  const steps = [
    { when: 'Now', state: 'On', box: 'bg-success-20 rounded-l-sm' },
    { when: 'From 7 January', state: 'Paused', box: 'border border-dashed border-muted' },
    { when: 'From the Izar upgrade', state: 'On again, expected in Q1 2027', box: 'bg-success-20 rounded-r-sm' },
  ];
  return (
    <div className="border-t border-border pt-5">
      <h3 className="mb-2 text-sm/6 font-semibold text-foreground">Attester slashings</h3>
      <ol className="grid grid-cols-[1fr_1.3fr_1.5fr] gap-1">
        {steps.map(s => (
          <li key={s.when} className="flex flex-col gap-1">
            <div className={clsx('flex flex-1 items-center px-3 py-2 text-sm/5 font-medium text-foreground', s.box)}>
              {s.state}
            </div>
            <div className="text-xs/5 text-muted">{s.when}</div>
          </li>
        ))}
      </ol>
    </div>
  );
}

function DesignA({ release, at, data }: Props & { data: Data }): JSX.Element {
  return (
    <div className="space-y-6">
      <Card>
        <div className="flex flex-col gap-6">
          <div className="flex flex-col justify-between gap-5 lg:flex-row">
            <Intro release={release} />
            <div className="shrink-0 space-y-1 lg:text-right">
              <Countdown at={at} />
              <Goes at={at} />
            </div>
          </div>
          <div className="border-t border-border pt-5">
            <div className="flex flex-wrap items-baseline gap-x-3">
              <span className="text-5xl font-semibold tracking-tight text-success tabular-nums sm:text-6xl">
                {formatShare(data.share.updated)}
              </span>
              <span className="text-lg/7 text-foreground">of stake has updated</span>
              {data.gained > 0 && (
                <span className="text-sm/6 text-muted tabular-nums sm:ml-auto">
                  Up {points(data.gained)} points in 24 hours
                </span>
              )}
            </div>
            <div className="max-sm:mt-3">
              <StakeBar share={data.share} />
            </div>
            <div className="mt-4 space-y-4">
              <Legend share={data.share} />
              <Estimate />
            </div>
          </div>
        </div>
      </Card>

      <Card title="What the change does">
        <div className="flex flex-col gap-6">
          <FactStrip />
          <Pause />
        </div>
      </Card>

      <Card title="Who needs to update" subtitle="Use the version listed or a later one">
        <div className="space-y-6">
          <Roles />
          <ClientRows data={data} all />
        </div>
      </Card>

      <Card title="Progress so far" subtitle="Each point covers the 24 hours before it">
        <Trend summary={data.summary} activatesAt={at} height={280} only />
      </Card>

      <ExternalResourcesCard links={release.links} />
    </div>
  );
}

function Phases(): JSX.Element {
  const rows: Array<{ name: string; paused: boolean }> = [
    { name: 'Attester slashings', paused: true },
    { name: 'Proposer slashings', paused: false },
    { name: 'Stake needed for finality', paused: false },
  ];
  return (
    <div className="grid grid-cols-[1fr_1.4fr_1fr] gap-x-1 gap-y-2 text-xs/5">
      <div className="text-muted">Today</div>
      <div className="border-l border-foreground pl-2 font-semibold text-foreground">7 January</div>
      <div className="border-l border-foreground pl-2 font-semibold text-foreground">
        Izar upgrade<span className="block font-normal text-muted">expected in Q1 2027</span>
      </div>
      {rows.map(r => (
        <div key={r.name} className="contents">
          <div className="col-span-3 pt-2 text-sm/6 font-medium text-foreground">{r.name}</div>
          {r.paused ? (
            <>
              <div className="flex h-9 items-center rounded-l-sm bg-success px-3 font-medium text-on-solid">On</div>
              <div className="flex h-9 items-center border border-dashed border-muted px-3 font-medium text-foreground">
                Paused
              </div>
              <div className="flex h-9 items-center rounded-r-sm bg-success px-3 font-medium text-on-solid">
                On again
              </div>
            </>
          ) : (
            <div className="col-span-3 flex h-9 items-center rounded-sm bg-success-20 px-3 font-medium text-foreground">
              No change
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

function DesignB({ release, at, data }: Props & { data: Data }): JSX.Element {
  return (
    <div className="space-y-6">
      <Intro release={release} />
      <Card>
        <div className="flex flex-col gap-6">
          <dl className="grid grid-cols-2 gap-x-6 gap-y-5 lg:grid-cols-[auto_auto_1fr]">
            <div className="lg:pr-10">
              <dt className="text-xs/5 font-medium text-muted">Stake that has updated</dt>
              <dd className="text-4xl/11 font-semibold tracking-tight text-success tabular-nums">
                {formatShare(data.share.updated)}
              </dd>
              <dd className="text-xs/5 text-muted">Up {points(data.gained)} points in 24 hours</dd>
            </div>
            <div className="lg:pr-10">
              <dt className="text-xs/5 font-medium text-muted">Still needed for half</dt>
              <dd className="text-4xl/11 font-semibold tracking-tight text-foreground tabular-nums">
                {points(0.5 - data.share.updated)}
              </dd>
              <dd className="text-xs/5 text-muted">points</dd>
            </div>
            <div className="max-lg:col-span-2 lg:justify-self-end">
              <dt className="mb-1 text-xs/5 font-medium text-muted">Time left</dt>
              <dd>
                <Countdown at={at} align="start" />
              </dd>
            </div>
          </dl>
          <div className="flex flex-col gap-3">
            <Legend share={data.share} solid />
            <Trend summary={data.summary} activatesAt={at} height={360} />
            <div className="flex items-center gap-2 text-xs/5 text-foreground">
              <span className="w-6 border-t-2 border-dashed border-foreground" />
              Half of stake
            </div>
            <Estimate />
          </div>
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="What changes, and for how long">
          <Phases />
        </Card>
        <Card title="Why">
          <div className="space-y-5">
            <div className="flex gap-5 max-sm:flex-col">
              <div className="shrink-0">
                <ShieldPicture />
              </div>
              <p className="text-sm/6 text-foreground">{FACTS[1]?.text}</p>
            </div>
            <div className="flex gap-5 max-sm:flex-col">
              <div className="shrink-0">
                <MajorityPicture />
              </div>
              <p className="text-sm/6 text-foreground">{FACTS[3]?.text}</p>
            </div>
          </div>
        </Card>
      </div>

      <Card title="Who needs to update">
        <div className="space-y-6">
          <Roles />
          <ClientRows data={data} />
        </div>
      </Card>
      <ExternalResourcesCard links={release.links} />
    </div>
  );
}

function Waffle({ data }: { data: Data }): JSX.Element {
  const updated = Math.floor(data.share.updated * 100);
  const part = data.share.updated * 100 - updated;
  const unknown = Math.round(data.share.unknown * 100);
  const cells = Array.from({ length: 100 }, (_, i) =>
    i < updated ? ('updated' as const) : i >= 100 - unknown ? ('unknown' as const) : ('old' as const)
  );
  const half = (from: number): JSX.Element => (
    <div className="grid grid-cols-10 gap-1 sm:gap-1.5">
      {cells.slice(from, from + 50).map((s, i) => (
        <div key={from + i} className={clsx('aspect-square overflow-hidden rounded-2xs', FILL[s])}>
          {from + i === updated && <div className="h-full bg-success" style={{ width: `${part * 100}%` }} />}
        </div>
      ))}
    </div>
  );
  return (
    <div>
      {half(0)}
      <div className="my-2 flex items-center gap-2 text-xs/5 font-semibold text-foreground">
        <span className="h-0.5 flex-1 bg-foreground" />
        Half of stake
        <span className="h-0.5 flex-1 bg-foreground" />
      </div>
      {half(50)}
    </div>
  );
}

function DesignC({ release, at, data }: Props & { data: Data }): JSX.Element {
  const [role, setRole] = useState<'validators' | 'node' | 'none'>('validators');
  return (
    <div className="space-y-6">
      <Card>
        <div className="grid gap-x-8 gap-y-6 lg:grid-cols-[1fr_22rem]">
          <div className="flex flex-col gap-6">
            <Intro release={release} />
            <div>
              <div className="text-5xl font-semibold tracking-tight text-foreground tabular-nums sm:text-6xl">
                <span className="text-success">{formatShare(data.share.updated)}</span>
                <span className="text-2xl text-muted"> updated, over 50% needed</span>
              </div>
              <p className="mt-2 text-sm/6 text-muted">
                Each square is 1% of all stake. Up {points(data.gained)} points in 24 hours.
              </p>
            </div>
          </div>
          <div className="lg:row-span-2">
            <Waffle data={data} />
          </div>
          <div className="flex flex-col gap-6">
            <ul className="space-y-1.5">
              {ORDER.map(s => (
                <li key={s} className="flex items-center gap-3 text-sm/6">
                  <span className={clsx('size-4 rounded-2xs', FILL[s])} />
                  <span className="w-24 text-foreground">{LABEL[s]}</span>
                  <span className="font-semibold text-foreground tabular-nums">{formatShare(data.share[s])}</span>
                </li>
              ))}
            </ul>
            <Estimate />
            <div className="border-t border-border pt-4">
              <Countdown at={at} align="start" />
              <Goes at={at} />
            </div>
          </div>
        </div>
      </Card>

      <Card title="Do you need to do anything?">
        <div className="space-y-5">
          <SegmentedControl
            ariaLabel="What you run"
            value={role}
            onChange={setRole}
            options={[
              { value: 'validators', label: 'I run validators' },
              { value: 'node', label: 'I run a node' },
              { value: 'none', label: 'Neither' },
            ]}
          />
          {role === 'none' ? (
            <p className="text-sm/6 text-foreground">No. The change needs nothing from you.</p>
          ) : (
            <>
              <p className="text-sm/6 text-foreground">
                Yes. Update {role === 'validators' ? 'your beacon node and your validator client' : 'your beacon node'}{' '}
                before 7 January, 06:27:35 UTC, to the version below or a later one.
              </p>
              <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                {VERSIONS.map(v => (
                  <li key={v.client} className="flex flex-col gap-1 rounded-sm border border-border p-3">
                    <ClientLabel client={v.client} noLink />
                    <VersionLink client={v.client} />
                  </li>
                ))}
              </ul>
              <Fine />
            </>
          )}
        </div>
      </Card>

      <div>
        <Title>What the change does</Title>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          {FACTS.map(f => (
            <Card key={f.title}>
              <div className="flex items-center gap-5 max-sm:flex-col max-sm:items-start">
                <div className="shrink-0">{f.picture}</div>
                <div>
                  <h3 className="text-sm/6 font-semibold text-foreground">{f.title}</h3>
                  <p className="text-sm/6 text-muted">{f.text}</p>
                </div>
              </div>
            </Card>
          ))}
        </div>
      </div>

      <Card title="Progress by client">
        <ClientRows data={data} />
      </Card>
      <p className="text-sm/6 text-muted">
        Read <A href={EIP}>EIP-8560</A> or the <A href={EF}>Ethereum Foundation announcement</A>.
      </p>
    </div>
  );
}

export function Proto(props: Props): JSX.Element {
  const data = useData(props.release, props.at);
  const D = props.design === 'a' ? DesignA : props.design === 'b' ? DesignB : DesignC;
  return (
    <Container>
      <div className="mb-6">
        <Button variant="secondary" size="sm" rounded="sm" leadingIcon={<ChevronLeftIcon />}>
          All Forks
        </Button>
      </div>
      {data ? <D {...props} data={data} /> : <MinusCircleIcon className="size-6 text-muted" />}
    </Container>
  );
}
