/** The runs a reader picked out: those where a threshold takes this many holders */
export interface Pick {
  threshold: number;
  holders: number | null;
}

export interface OutcomesProps {
  /** Each run's holder counts for ⅓, ½ and ⅔ */
  needed: Array<Array<number | null>>;
  today: Array<number | null>;
  pinned: Array<Array<number | null>> | null;
  pick: Pick | null;
  /** Whether every run comes out the same because nothing is left to chance */
  certain: boolean;
  onPick: (pick: Pick | null) => void;
}
