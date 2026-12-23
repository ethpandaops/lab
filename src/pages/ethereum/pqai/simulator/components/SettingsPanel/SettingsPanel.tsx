import { useEffect, useId, useRef, useState, type JSX } from 'react';
import clsx from 'clsx';
import { XMarkIcon } from '@heroicons/react/20/solid';

import { Button } from '@/components/Elements/Button';
import { AdvancedControls } from '@/pages/ethereum/pqai/simulator/components/AdvancedControls';
import { SettingTabs } from '@/pages/ethereum/pqai/simulator/components/SettingTabs';
import { ADVANCED, changedIn, type AdvancedTab } from '@/pages/ethereum/pqai/simulator/utils/scenario';

import type { SettingsPanelProps } from './SettingsPanel.types';

/** The settings past the main ones: under the bar they belong to, or on a phone in a sheet, either way beside the rings so they react in view */
export function SettingsPanel({
  scenario,
  largest,
  orbitWaitEpochs,
  onChange,
  active,
  runs,
  onActive,
  onClose,
  docked = false,
}: SettingsPanelProps): JSX.Element {
  const [tab, setTab] = useState<AdvancedTab>('stakers');
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => closeRef.current?.focus({ preventScroll: true }), []);

  return (
    <section
      role="dialog"
      aria-labelledby={titleId}
      onKeyDown={event => event.key === 'Escape' && onClose()}
      className={clsx(
        'z-30 flex flex-col border-border bg-surface',
        docked
          ? 'absolute top-full right-0 mt-2 max-h-dvh-less-66 w-88 rounded-sm border xl:max-h-dvh-less-56'
          : 'fixed inset-x-0 bottom-0 h-80 border-t transition-transform duration-300 motion-reduce:transition-none lg:hidden starting:translate-y-full'
      )}
    >
      <div className="flex items-center justify-between py-0.5 pr-0.5 pl-4">
        <h2 id={titleId} className="text-sm/6 font-semibold text-foreground">
          Advanced
        </h2>
        <div className="flex items-center">
          <Button
            ref={closeRef}
            variant="blank"
            size="lg"
            iconOnly
            leadingIcon={<XMarkIcon />}
            aria-label="Close advanced settings"
            className="size-11 justify-center"
            onClick={onClose}
          />
        </div>
      </div>
      <SettingTabs
        label="Advanced settings"
        tabs={ADVANCED.map(t => ({ id: t.id, label: t.label, changed: changedIn(scenario, t.id) }))}
        value={tab}
        onChange={setTab}
      />
      <div key={tab} className="flex min-h-0 min-w-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain p-4">
        <AdvancedControls
          tab={tab}
          scenario={scenario}
          largest={largest}
          orbitWaitEpochs={orbitWaitEpochs}
          disabled={false}
          onChange={onChange}
          active={active}
          runs={runs}
          onActive={onActive}
        />
      </div>
    </section>
  );
}
