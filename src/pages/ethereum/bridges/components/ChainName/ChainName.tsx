import type { JSX } from 'react';
import clsx from 'clsx';

import { CHAIN_LOGOS, type BridgeChain } from '@/pages/ethereum/bridges/constants';
import { chainName, custodyName } from '@/pages/ethereum/bridges/utils/bridges';

import type { ChainNameProps } from './ChainName.types';

/** A chain's official logo, where it has one, beside its name; the name alone otherwise */
export function ChainName({ chain, size = 16, custody = false, className }: ChainNameProps): JSX.Element {
  const logo = CHAIN_LOGOS[chain as BridgeChain];
  const name = custody && chain ? custodyName(chain) : chainName(chain);
  return (
    <span className={clsx('inline-flex items-center gap-1.5', className)}>
      {logo && (
        <>
          <img
            src={logo.light}
            alt=""
            className={clsx('shrink-0', logo.dark && 'on-dark:hidden')}
            style={{ width: size, height: size }}
          />
          {logo.dark && (
            <img
              src={logo.dark}
              alt=""
              className="hidden shrink-0 on-dark:inline"
              style={{ width: size, height: size }}
            />
          )}
        </>
      )}
      {name}
    </span>
  );
}
