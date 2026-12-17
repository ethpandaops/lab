export interface ForkChoiceAtReorgProps {
  /** Start of the orphaned block's slot (unix seconds) */
  slotStartDateTime: number;
  /** Root of the orphaned block the page shows */
  blockRoot: string;
}
