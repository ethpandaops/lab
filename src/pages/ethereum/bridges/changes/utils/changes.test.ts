import { describe, expect, it } from 'vitest';

import type { FctBridgeContractChange } from '@/api/types.gen';
import type { ChangeGroup } from '@/pages/ethereum/bridges/constants';

import { affectsFunds, changeEvents, eventsOfKinds, parseKinds, protocolEvents } from './changes';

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
      groups: ['upgrades', 'control', 'setup'],
      affectsFunds: true,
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
    expect(event).toMatchObject({ groups: ['setup'], affectsFunds: false });
  });

  it('names an upgrade event that carries no previous implementation as upgraded', () => {
    const [event] = changeEvents(
      [change({ event_name: 'changed_master_copy', previous_value: '', label: 'Safe' })],
      undefined
    );
    expect(event?.sentence).toBe('Safe upgraded.');
  });

  it('keeps a Safe signer rotation, words announced upgrades and game changes for what they do, and parts LayerZero app settings', () => {
    const events = changeEvents(
      [
        change({
          transaction_hash: '0xsafe',
          change_type: 'admin',
          event_name: 'added_owner',
          previous_value: '',
          new_value: '0xnew',
          log_index: 1,
        }),
        change({
          transaction_hash: '0xsafe',
          change_type: 'admin',
          event_name: 'removed_owner',
          previous_value: '0xold',
          new_value: '',
          log_index: 2,
        }),
        change({
          transaction_hash: '0xlighter',
          chain: 'lighter',
          event_name: 'upgrade_announced',
          label: 'UpgradeGatekeeper',
        }),
        change({
          transaction_hash: '0xgame',
          event_name: 'implementation_set',
          subject: '0',
          label: 'DisputeGameFactory',
        }),
        change({
          transaction_hash: '0xgame',
          event_name: 'implementation_set',
          subject: '10',
          label: 'DisputeGameFactory',
        }),
        change({
          transaction_hash: '0xgame',
          event_name: 'implementation_set',
          subject: '9',
          label: 'DisputeGameFactory',
        }),
        change({
          transaction_hash: '0xlz',
          chain: 'layerzero',
          change_type: 'dvn_config',
          role: 'endpoint',
          subject: '0xapp@30101',
        }),
        change({
          transaction_hash: '0xlz',
          chain: 'layerzero',
          change_type: 'config',
          role: 'endpoint',
          subject: '0xapp@30184',
        }),
        change({
          transaction_hash: '0xlz',
          chain: 'layerzero',
          change_type: 'dvn_config',
          role: 'endpoint',
          subject: '@30101',
        }),
      ],
      undefined
    );
    const byHash = (hash: string, kind?: ChangeGroup): string | undefined =>
      events.find(e => e.transactionHash === hash && (!kind || e.groups.includes(kind)))?.sentence;
    expect(byHash('0xsafe')).toBe('Admin changed on OptimismPortal.');
    expect(byHash('0xlighter')).toBe('Upgrade announced on UpgradeGatekeeper.');
    expect(byHash('0xgame')).toBe('New dispute game implementation for game types 0, 9 and 10 on DisputeGameFactory.');
    expect(byHash('0xlz', 'apps')).toBe('Settings changed for 1 LayerZero app.');
    expect(byHash('0xlz', 'proof')).toBe('Default DVN settings changed for 1 pathway.');
    expect(protocolEvents(events).some(e => e.groups.includes('apps'))).toBe(false);
  });

  it('marks as affecting funds pauses, custody and verifier changes, and upgrades and new owners of contracts that hold funds', () => {
    expect(affectsFunds(change({}))).toBe(true);
    expect(affectsFunds(change({ role: 'system_config', label: 'SystemConfig' }))).toBe(false);
    expect(affectsFunds(change({ event_name: 'upgrade_announced' }))).toBe(false);
    expect(affectsFunds(change({ previous_value: '' }))).toBe(false);
    expect(affectsFunds(change({ change_type: 'game_type', event_name: 'retirement_timestamp_set' }))).toBe(true);
    expect(affectsFunds(change({ change_type: 'custody', event_name: 'portal_authorized' }))).toBe(true);
    expect(affectsFunds(change({ change_type: 'owner' }))).toBe(true);
    expect(affectsFunds(change({ change_type: 'owner', role: 'system_config', label: 'SystemConfig' }))).toBe(false);
    expect(affectsFunds(change({ change_type: 'permission', role: 'upgrade_executor' }))).toBe(true);
    expect(affectsFunds(change({ change_type: 'verifier', role: 'rollup', event_name: 'state_root_verifier' }))).toBe(
      true
    );
    expect(affectsFunds(change({ change_type: 'pause', event_name: 'desert_mode', chain: 'lighter' }))).toBe(true);
    expect(affectsFunds(change({ chain: 'layerzero', role: '', change_type: 'owner', subject: '0xapp@1' }))).toBe(
      false
    );
    expect(affectsFunds(change({ change_type: 'pause', event_name: 'pause_started' }))).toBe(true);
    expect(affectsFunds(change({ change_type: 'config' }))).toBe(false);
  });

  it('filters events by any of their groups, and leaves app settings out unless picked', () => {
    const events = changeEvents(
      [
        change({ transaction_hash: '0x1' }),
        change({ transaction_hash: '0x1', address: '0xs', label: 'SystemConfig', change_type: 'owner' }),
        change({ transaction_hash: '0x2', change_type: 'config', address: '0xc' }),
        change({ transaction_hash: '0x3', chain: 'layerzero', change_type: 'config', role: '', subject: '0xapp@1' }),
      ],
      undefined
    );
    const hashes = (kinds: string | undefined): string[] =>
      eventsOfKinds(events, parseKinds(kinds)).map(event => event.transactionHash);
    expect(parseKinds('upgrades,bogus,constructor,upgrades,apps')).toEqual(['upgrades', 'apps']);
    expect(hashes(undefined)).toEqual(['0x1', '0x2']);
    expect(hashes('control')).toEqual(['0x1']);
    expect(hashes('setup,apps')).toEqual(['0x2', '0x3']);
  });

  it('summarizes a transaction with more than three sentences and keeps each one apart, but not one with three', () => {
    const rows = [
      change({ address: '0xp' }),
      change({ address: '0xs', label: 'SystemConfig', role: 'system_config', change_type: 'owner' }),
      change({ address: '0xl', label: 'ETHLockbox', role: 'eth_lockbox', change_type: 'custody' }),
      change({ address: '0xf', label: 'DisputeGameFactory', role: 'dispute_game_factory', change_type: 'config' }),
      change({ address: '0xg', label: 'L1StandardBridge', role: 'l1_standard_bridge', change_type: 'config' }),
    ];
    const [big] = changeEvents(rows, undefined);
    expect(big?.sentence).toBe(
      'OP Mainnet upgrade: upgrades on 1 contract, control changes on 2 and config changes on 2.'
    );
    expect(big?.details).toEqual([
      'OptimismPortal upgraded.',
      'Custody moved on ETHLockbox.',
      'Owner changed on SystemConfig.',
      'Config changed on DisputeGameFactory and L1StandardBridge.',
    ]);
    expect(big?.groups).toEqual(['upgrades', 'control', 'setup']);
    const [small] = changeEvents(rows.slice(0, 3), undefined);
    expect(small?.sentence).toBe(
      'OptimismPortal upgraded. Custody moved on ETHLockbox. Owner changed on SystemConfig.'
    );
    expect(small?.details).toBeUndefined();
  });

  it('calls a summary an upgrade only when a contract was upgraded, and counts each group’s contracts', () => {
    const rows = [
      change({ address: '0xf', label: 'DisputeGameFactory', event_name: 'implementation_set', subject: '0' }),
      change({ address: '0xf', label: 'DisputeGameFactory', event_name: 'implementation_set', subject: '1' }),
      change({ address: '0xl', label: 'ETHLockbox', change_type: 'custody', event_name: 'portal_authorized' }),
      change({ address: '0xs', label: 'SystemConfig', change_type: 'owner' }),
      change({ address: '0xc', label: 'L1CrossDomainMessenger', change_type: 'config' }),
    ];
    expect(changeEvents(rows, undefined)[0]?.sentence).toBe(
      'OP Mainnet changes: upgrades on 1 contract, control changes on 2 and config changes on 1.'
    );
    const [withUpgrade] = changeEvents(
      [...rows, change({ address: '0xp' }), change({ address: '0xq', label: 'L1StandardBridge' })],
      undefined
    );
    expect(withUpgrade?.sentence).toBe(
      'OP Mainnet upgrade: upgrades on 3 contracts, control changes on 2 and config changes on 1.'
    );
    const [blacklist] = changeEvents(
      [
        ...rows,
        change({
          address: '0xr',
          label: 'AnchorStateRegistry',
          change_type: 'game_type',
          event_name: 'dispute_game_blacklisted',
          log_index: 1,
        }),
        change({
          address: '0xr',
          label: 'AnchorStateRegistry',
          change_type: 'game_type',
          event_name: 'dispute_game_blacklisted',
          log_index: 2,
        }),
      ],
      undefined
    );
    expect(blacklist).toMatchObject({ groups: ['upgrades', 'control', 'proof', 'setup'], affectsFunds: true });
    expect(blacklist?.details).toContain('2 dispute games blacklisted on AnchorStateRegistry.');
  });

  it('counts contracts when chains share a label', () => {
    const rows = ['op_mainnet', 'unichain', 'base'].map(chain => change({ address: `0x${chain}`, chain }));
    expect(changeEvents(rows, undefined)[0]?.sentence).toBe('3 contracts upgraded, including OptimismPortal.');
  });
});
