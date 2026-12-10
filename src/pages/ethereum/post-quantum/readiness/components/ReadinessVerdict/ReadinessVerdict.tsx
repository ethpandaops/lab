import type { JSX, ReactNode } from 'react';
import clsx from 'clsx';

import { Card } from '@/components/Layout/Card';

export interface ReadinessVerdictProps {
  question: string;
  answer: 'Yes' | 'No' | 'No real change';
  /** Whether the answer is good news or bad, which colours it; null when it is neither */
  good: boolean | null;
  /** The numbers behind the answer */
  detail: ReactNode;
}

/**
 * The page's question answered yes, no, or no real change, with the numbers behind the answer.
 */
export function ReadinessVerdict({ question, answer, good, detail }: ReadinessVerdictProps): JSX.Element {
  return (
    <Card>
      <div className="flex max-w-4xl flex-col gap-1">
        <span className="text-sm text-muted">{question}</span>
        <span
          className={clsx(
            'text-3xl/9 font-semibold tracking-tight',
            good === null ? 'text-foreground' : good ? 'text-success' : 'text-danger'
          )}
        >
          {answer}
        </span>
        <p className="text-sm/6 text-foreground">{detail}</p>
      </div>
    </Card>
  );
}
