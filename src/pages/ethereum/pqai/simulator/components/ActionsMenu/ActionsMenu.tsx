import { useEffect, useState, type JSX } from 'react';
import { EllipsisHorizontalIcon, QuestionMarkCircleIcon } from '@heroicons/react/24/outline';

import { Button } from '@/components/Elements/Button';
import { CopyToClipboard } from '@/components/Elements/CopyToClipboard';
import { Dropdown, DropdownItem } from '@/components/Elements/Dropdown';
import { LinkGlyph, PinGlyph } from '@/pages/ethereum/pqai/simulator/components/Glyphs';
import { IconButton } from '@/pages/ethereum/pqai/simulator/components/IconButton';

import type { ActionsMenuProps } from './ActionsMenu.types';

/** How long the tick shows after copying */
const COPIED_MS = 1600;

/** Everything to do with the page besides changing the scenario: quiet icons, or on a phone one menu */
export function ActionsMenu({ pinned, onPin, link, onHow, disabled }: ActionsMenuProps): JSX.Element {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), COPIED_MS);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <CopyToClipboard content={async () => link()} successMessage="Link copied" onSuccess={() => setCopied(true)}>
      {({ onClick: copy }) => {
        const actions = [
          { id: 'how', label: 'How this works', icon: <QuestionMarkCircleIcon className="size-5" />, onClick: onHow },
          { id: 'pin', label: pinned ? 'Unpin' : 'Pin to compare', icon: <PinGlyph pinned={pinned} />, onClick: onPin },
          { id: 'copy', label: 'Copy link', icon: <LinkGlyph copied={copied} />, onClick: () => void copy() },
        ];
        return (
          <>
            <div className="-mr-2 flex max-md:hidden">
              {actions.map(a => (
                <IconButton key={a.id} label={a.label} disabled={disabled} onClick={a.onClick}>
                  {a.icon}
                </IconButton>
              ))}
            </div>
            <Dropdown
              className="-mr-2 md:hidden"
              trigger={
                <Button
                  variant="blank"
                  size="xl"
                  iconOnly
                  leadingIcon={<EllipsisHorizontalIcon />}
                  aria-label="More actions"
                  disabled={disabled}
                  className="size-11 justify-center"
                />
              }
            >
              {actions.map(a => (
                <DropdownItem key={a.label} icon={a.icon} onClick={a.onClick} className="min-h-11">
                  {a.label}
                </DropdownItem>
              ))}
            </Dropdown>
          </>
        );
      }}
    </CopyToClipboard>
  );
}
