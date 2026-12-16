export interface SlotArrivalsProps {
  /** Slot start, Unix seconds */
  timestamp: number;
  /** The slot's canonical block root, marked among competing roots */
  canonicalRoot?: string;
}
