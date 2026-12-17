export interface ChainNameProps {
  /** A bridge table's `chain` value */
  chain: string | undefined;
  /** Logo size in pixels */
  size?: number;
  /** Names a custody contract, as the ETH held views do: LayerZero's is Stargate's pool */
  custody?: boolean;
  className?: string;
}

export interface ChainNamesProps {
  chains: string[];
  size?: number;
  className?: string;
}
