import { describe, expect, it } from 'vitest';

import type { FctBridgeContractChange } from '@/api/types.gen';

import { changeEvents } from './changes';

const change = (over: Partial<FctBridgeContractChange>): FctBridgeContractChange => ({
  transaction_hash: '0xtx',
  block_date_time: 100,
  chain: 'op_mainnet',
  shared_with: [],
  address: '0xa',
  label: 'OptimismPortal',
  role: 'portal',
  change_type: 'upgrade',
  event_name: 'implementation_slot_set',
  previous_value: '0xold',
  new_value: '0xnew',
  ...over,
});

describe('changeEvents', () => {
  it('writes one sentence per transaction, dropping the initialize of a contract the same transaction upgraded', () => {
    const [event] = changeEvents(
      [
        change({ address: '0xc', label: 'SystemConfig', role: 'system_config' }),
        change({ change_type: 'initialize', address: '0xc', label: 'SystemConfig', role: 'system_config' }),
        change({ change_type: 'owner', address: '0xc', label: 'SystemConfig', role: 'system_config' }),
        change({ address: '0xu', chain: 'unichain', shared_with: [] }),
        change({ change_type: 'initialize', address: '0xb', label: 'L1StandardBridge', role: 'l1_standard_bridge' }),
      ],
      undefined
    );
    expect(event).toEqual({
      transactionHash: '0xtx',
      time: 100,
      chains: ['op_mainnet', 'unichain'],
      types: ['upgrade', 'owner', 'initialize'],
      sentence:
        'OptimismPortal and SystemConfig upgraded. Owner changed on SystemConfig. L1StandardBridge initialized.',
    });
  });

  it('counts contracts past three and names the most important first', () => {
    const rows = ['0x1', '0x2', '0x3', '0x4'].map((address, i) =>
      change({
        address,
        label: ['Inbox', 'Outbox', 'Bridge', 'Rollup'][i],
        role: ['inbox', 'outbox', 'bridge', 'rollup'][i],
      })
    );
    expect(changeEvents(rows, undefined)[0]?.sentence).toBe(
      '4 contracts upgraded, including Bridge, Rollup and Outbox.'
    );
  });

  it('keeps a shared contract’s change for the chains it serves, newest first', () => {
    const events = changeEvents(
      [
        change({ transaction_hash: '0xold', block_date_time: 1, chain: 'base' }),
        change({ transaction_hash: '0xnew', block_date_time: 2, shared_with: ['unichain'] }),
      ],
      'unichain'
    );
    expect(events.map(e => e.transactionHash)).toEqual(['0xnew']);
  });

  it('names a proxy that got its first implementation as deployed, and drops an owner set back to where it started', () => {
    const [event] = changeEvents(
      [
        change({
          previous_value: '0x0000000000000000000000000000000000000000',
          label: 'ETHLockbox',
          role: 'eth_lockbox',
        }),
        change({
          address: '0xp',
          change_type: 'owner',
          previous_value: '0xsafe',
          new_value: '0xdeployer',
          log_index: 1,
        }),
        change({
          address: '0xp',
          change_type: 'owner',
          previous_value: '0xdeployer',
          new_value: '0xsafe',
          log_index: 2,
        }),
      ],
      undefined
    );
    expect(event?.sentence).toBe('ETHLockbox deployed.');
    expect(event?.types).toEqual(['upgrade']);
  });

  it('names an upgrade event that carries no previous implementation as upgraded', () => {
    const [event] = changeEvents(
      [change({ event_name: 'implementation_set', previous_value: '', label: 'DisputeGameFactory' })],
      undefined
    );
    expect(event?.sentence).toBe('DisputeGameFactory upgraded.');
  });

  it('counts contracts when chains share a label', () => {
    const rows = ['op_mainnet', 'unichain', 'base'].map(chain => change({ address: `0x${chain}`, chain }));
    expect(changeEvents(rows, undefined)[0]?.sentence).toBe('3 contracts upgraded, including OptimismPortal.');
  });
});
