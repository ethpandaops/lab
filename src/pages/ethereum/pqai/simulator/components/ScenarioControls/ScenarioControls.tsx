import { useState, type JSX } from 'react';
import { ChevronDownIcon, ChevronRightIcon } from '@heroicons/react/20/solid';
import { Disclosure, DisclosureButton, DisclosurePanel } from '@headlessui/react';

import { Button } from '@/components/Elements/Button';
import { Card } from '@/components/Layout/Card';
import { AdvancedControls } from '@/pages/ethereum/pqai/simulator/components/AdvancedControls';
import { MainControls } from '@/pages/ethereum/pqai/simulator/components/MainControls';
import { SettingTabs } from '@/pages/ethereum/pqai/simulator/components/SettingTabs';
import { SnapshotNote } from '@/pages/ethereum/pqai/simulator/components/SnapshotNote';
import {
  ADVANCED,
  changedCount,
  changedIn,
  DEFAULT_SCENARIO,
  isDefault,
  type AdvancedTab,
} from '@/pages/ethereum/pqai/simulator/utils/scenario';

import type { ScenarioControlsProps } from './ScenarioControls.types';

/** Who merges and when, with everything else under "Advanced" */
export function ScenarioControls({
  scenario,
  largest,
  snapshotDay,
  orbitWaitEpochs,
  running,
  disabled,
  withMergers,
  onAdvanced,
  onChange,
  active,
  runs,
  onActive,
}: ScenarioControlsProps): JSX.Element {
  const changed = changedCount(scenario);
  const [tab, setTab] = useState<AdvancedTab>('stakers');
  const reset = (): void => onChange({ ...DEFAULT_SCENARIO, by: scenario.by, decider: scenario.decider });

  return (
    <Card
      title="Scenario"
      subtitle={onAdvanced && <SnapshotNote day={snapshotDay} running={running} />}
      actions={
        !isDefault(scenario) && (
          <Button variant="blank" size="xs" onClick={reset}>
            Reset
          </Button>
        )
      }
    >
      <fieldset disabled={disabled} className="flex min-w-0 flex-col gap-4">
        <MainControls scenario={scenario} snapshotDay={snapshotDay} withMergers={withMergers} onChange={onChange} />

        {onAdvanced ? (
          <button
            type="button"
            onClick={onAdvanced}
            className="-mb-2 flex h-11 w-full cursor-pointer items-center justify-between border-t border-border pt-2 text-sm font-medium text-foreground focus:outline-hidden focus-visible:ring-2 focus-visible:ring-primary-50"
          >
            Advanced
            <span className="flex items-center gap-2 text-xs font-normal text-primary">
              {changed > 0 && `${changed} changed`}
              <ChevronRightIcon className="size-5 text-muted" />
            </span>
          </button>
        ) : (
          <Disclosure as="div" className="border-t border-border pt-2">
            <DisclosureButton className="group flex h-9 w-full items-center justify-between rounded-sm text-sm font-medium text-foreground focus:outline-hidden focus-visible:ring-2 focus-visible:ring-primary-50">
              Advanced
              <span className="flex items-center gap-2 text-xs font-normal text-primary">
                {changed > 0 && `${changed} changed`}
                <ChevronDownIcon className="size-5 text-muted transition-transform group-data-open:rotate-180" />
              </span>
            </DisclosureButton>
            <DisclosurePanel className="flex flex-col gap-4 pt-2">
              <SettingTabs
                label="Advanced settings"
                tabs={ADVANCED.map(t => ({ id: t.id, label: t.label, changed: changedIn(scenario, t.id) }))}
                value={tab}
                onChange={setTab}
              />
              <AdvancedControls
                tab={tab}
                scenario={scenario}
                largest={largest}
                orbitWaitEpochs={orbitWaitEpochs}
                disabled={disabled}
                onChange={onChange}
                active={active}
                runs={runs}
                onActive={onActive}
              />
            </DisclosurePanel>
          </Disclosure>
        )}
      </fieldset>
    </Card>
  );
}
