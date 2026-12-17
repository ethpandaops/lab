export interface NoBridgeDataProps {
  /** Why there's nothing to show: the network has none of the tables, or they returned no rows */
  reason: 'network' | 'rows';
}
