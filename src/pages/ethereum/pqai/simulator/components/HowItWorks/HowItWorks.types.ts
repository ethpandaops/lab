export interface HowItWorksProps {
  id: string;
  /** Active validators today, and at the fork before anything merges */
  validators: { today: number; fork: number };
  forkDay: string;
  /** Who merges, such as "10 of the 20 largest" and "50% of the rest" */
  largest: string;
  rest: string;
  coreSize: number;
  runs: number;
  /** What stake with no known holder is called, and the word for one holder */
  unknown: string;
  one: string;
  onClose: () => void;
}
