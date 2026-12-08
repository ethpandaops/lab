import type { JSX, ReactNode } from 'react';
import clsx from 'clsx';

import { Card } from '@/components/Layout/Card';

interface Answer {
  question: string;
  answer: 'Yes' | 'No';
  /** Whether the answer is good news, which colours it */
  good: boolean;
  detail: ReactNode;
}

export interface ReadinessVerdictProps {
  answers: Answer[];
}

/**
 * The page's questions answered yes or no, each with the numbers behind the answer.
 */
export function ReadinessVerdict({ answers }: ReadinessVerdictProps): JSX.Element {
  return (
    <Card>
      <dl className={clsx('grid gap-6', answers.length > 1 && 'md:grid-cols-2')}>
        {answers.map(answer => (
          <div key={answer.question} className="flex flex-col gap-1">
            <dt className="text-sm text-muted">{answer.question}</dt>
            <dd
              className={clsx('text-3xl/9 font-semibold tracking-tight', answer.good ? 'text-success' : 'text-danger')}
            >
              {answer.answer}
            </dd>
            <dd className="text-sm/6 text-foreground">{answer.detail}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}
