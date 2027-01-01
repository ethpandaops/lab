/**
 * Contract data for the interactions table
 */
export interface ContractInteractionItem {
  address: string;
  name: string | null;
  gas: number;
  callCount: number;
  callTypes: string[];
}

export interface ContractInteractionsTableProps {
  /** Contract data to display */
  contracts: ContractInteractionItem[];
  /** Changes with what the rows were picked by, which sends the table back to its first page */
  resetKey?: string;
  /** Total gas for percentage calculations */
  totalGas: number;
  /** Callback when a contract row is clicked */
  onContractClick?: (contract: ContractInteractionItem) => void;
  /** Label for the percentage column (e.g., "% of Block", "% of EVM") */
  percentLabel?: string;
  /** Rows a page shows at first */
  pageSize?: number;
}
