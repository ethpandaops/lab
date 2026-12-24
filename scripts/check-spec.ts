/**
 * Compares the values and rules the PQ-Orbit pages follow with the latest consensus-specs. Fails with what moved, so
 * someone can decide whether the pages should follow. Prose and comments may change freely.
 */
import { setTimeout } from 'node:timers/promises';

import { SPEC, SPECS_COMMIT } from '../src/utils/consensus-spec.ts';

const REPOSITORY = 'ethereum/consensus-specs';
const BRANCH = 'master';
const TRIES = 3;
const VALUE_FILES = ['configs/mainnet.yaml', 'presets/mainnet/electra.yaml', 'presets/mainnet/izar.yaml'];
/** What the specs give a fork epoch that isn't scheduled */
const FAR_FUTURE_EPOCH = '18446744073709551615';
/** Functions that decide what merges at the fork, who is in the core and whose votes count, and how fast stake moves */
const RULES = {
  'specs/izar/fork.md': [
    'upgrade_to_izar',
    'upgrade_validators_to_izar',
    'get_upgrade_sweep_threshold',
    'is_legacy_validator',
    'is_valid_consolidation',
    'apply_consolidation',
    'process_consolidations',
    'initiate_legacy_validator_exits',
    'initialize_attesting_sets',
  ],
  'specs/izar/beacon-chain.md': [
    'get_attesting_candidates',
    'get_core_rank',
    'get_core_target_balance',
    'process_effective_balance_updates',
  ],
  'specs/gloas/beacon-chain.md': [
    'get_activation_churn_limit',
    'get_exit_churn_limit',
    'get_consolidation_churn_limit',
  ],
};

/** A file of the specs, empty when `ref` doesn't have it */
async function read(ref: string, path: string): Promise<string> {
  for (let left = TRIES; ; left--) {
    const response = await fetch(`https://raw.githubusercontent.com/${REPOSITORY}/${ref}/${path}`, {
      signal: AbortSignal.timeout(30_000),
    });
    if (response.ok) return response.text();
    if (response.status === 404) return '';
    if (left === 1) throw new Error(`${path} at ${ref}: HTTP ${response.status}`);
    await setTimeout(5_000);
  }
}

/** The code of a Python function in a spec without its comments, or undefined when the spec doesn't define it */
function rule(spec: string, name: string): string | undefined {
  const blocks = [...spec.matchAll(/^```python\n([\s\S]*?)^```/gm)].map(([, code = '']) => code);
  return blocks
    .find(code => new RegExp(`^def ${name}\\(`, 'm').test(code))
    ?.replace(/^ *"""[\s\S]*?"""\n/gm, '')
    .replace(/^ *#.*\n/gm, '');
}

const moved: string[] = [];

const latest = new Map<string, string>();
for (const file of await Promise.all(VALUE_FILES.map(path => read(BRANCH, path)))) {
  for (const [, name = '', value = ''] of file.matchAll(/^(\w+): *([^\s#]+)/gm)) latest.set(name, value);
}
for (const [name, ours] of Object.entries(SPEC)) {
  const theirs = latest.get(name);
  if (theirs !== String(ours)) moved.push(`${name} is ${theirs ?? 'gone'} in the specs and ${ours} in lab`);
}
const izar = latest.get('IZAR_FORK_EPOCH');
if (izar !== FAR_FUTURE_EPOCH) moved.push(`IZAR_FORK_EPOCH is ${izar ?? 'gone'}, and lab has no scheduled date for it`);

for (const [path, names] of Object.entries(RULES)) {
  const [ours, theirs] = await Promise.all([read(SPECS_COMMIT, path), read(BRANCH, path)]);
  for (const name of names) {
    const followed = rule(ours, name);
    if (followed === undefined) throw new Error(`${path} at ${SPECS_COMMIT} has no ${name}`);
    const now = rule(theirs, name);
    if (now !== followed) moved.push(`${name} in ${path} ${now === undefined ? 'is gone' : 'changed'}`);
  }
}

if (moved.length > 0) {
  console.error(`The specs moved away from what lab follows:\n${moved.map(line => `- ${line}`).join('\n')}`);
  console.error(`\nhttps://github.com/${REPOSITORY}/compare/${SPECS_COMMIT}...${BRANCH}`);
  process.exitCode = 1;
} else {
  console.log(`lab follows the latest specs (rules read at ${SPECS_COMMIT.slice(0, 9)})`);
}
