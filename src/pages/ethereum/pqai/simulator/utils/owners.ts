import type { DimValidatorLabel } from '@/api/types.gen';
import { UNATTRIBUTED } from '@/pages/ethereum/entities/utils/labels';
import type { CountRole } from '@/pages/ethereum/pqai/orbit/constants';

/** What holders are counted by: whose ETH it is, who it is staked with, or who runs the keys that vote */
export type CountBy = 'owner' | CountRole;

/** Who decides whether validators merge: a request comes from the withdrawal address, never from the operator */
export type Decider = Exclude<CountBy, 'operator_organisation'>;

/** The liquid staking protocol whose node operators can count one by one */
export const LIDO = 'lido';

/** Staking products, and companies when the product isn't known, that run ETH for clients they don't name */
const CLIENT_PRODUCTS = new Set(['staking_service', 'direct_staking', 'custody_staking', 'provider']);
const CLIENT_COMPANIES = new Set(['staking_provider', 'node_operator', 'provider']);

/** Labels of organisations and of staking products, whose kinds say who stakes for clients */
export interface LabelKinds {
  organisation: ReadonlyMap<string, DimValidatorLabel>;
  allocator: ReadonlyMap<string, DimValidatorLabel>;
}

const known = (label: string | undefined): label is string => !!label && label !== UNATTRIBUTED;

/**
 * Whose ETH a row's validators hold. The attribution names an owner only where it isn't the organisation the stake is
 * with, so otherwise that organisation is the owner, unless it stakes for clients: then nobody says whose ETH it is.
 */
export function ownerOf(
  row: { organisation?: string; allocator?: string; principal?: string },
  kinds: LabelKinds
): string {
  if (known(row.principal)) return row.principal;
  if (!known(row.organisation)) return UNATTRIBUTED;
  const forClients = known(row.allocator)
    ? CLIENT_PRODUCTS.has(kinds.allocator.get(row.allocator)?.kind ?? '')
    : stakesForClients(row.organisation, kinds);
  return forClients ? UNATTRIBUTED : row.organisation;
}

/** Whether an organisation runs validators for clients, whichever of them are its own */
export const stakesForClients = (organisation: string | undefined, kinds: LabelKinds): boolean =>
  CLIENT_COMPANIES.has(kinds.organisation.get(organisation ?? '')?.kind ?? '');

/** Who stands behind some validators */
export interface Behind {
  owner: string;
  organisation: string;
  operatorOrganisation: string;
  /** A single operator, such as one of Lido's node operators */
  operator: string;
}

/** Whether validators are in Lido's community module, which hundreds of small node operators run at 32 ETH each */
export const isCommunity = ({ operator }: Behind): boolean => operator.startsWith(`${LIDO}/3/`);

/**
 * Holders whose contracts only merge validators at one withdrawal address: each Rocket Pool minipool is a contract of
 * its own, and an ether.fi EigenPod rejects a merge into another pod
 */
const BY_ADDRESS = new Set(['rocket-pool', 'etherfi']);
export const mergesByAddress = ({ owner, organisation }: Behind): boolean =>
  BY_ADDRESS.has(owner) || BY_ADDRESS.has(organisation);

/** The holder some validators count under. With Lido split, each of its node operators is a holder of its own */
export function holderBehind(behind: Behind, by: CountBy, splitLido: boolean): string {
  if (by === 'operator_organisation') return behind.operatorOrganisation;
  const holder = by === 'owner' ? behind.owner : behind.organisation;
  return splitLido && holder === LIDO && known(behind.operator) ? behind.operator : holder;
}
