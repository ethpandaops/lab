import type { DimEigenlayerOperator } from '@/api/types.gen';
import type { Slashing } from '@/pages/ethereum/staking/utils/restaking';

export interface OperatorsTableProps {
  operators: DimEigenlayerOperator[];
}

export interface SlashingsTableProps {
  slashings: Slashing[];
}
