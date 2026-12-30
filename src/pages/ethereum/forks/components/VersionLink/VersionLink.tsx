import type { JSX } from 'react';
import { Link } from '@tanstack/react-router';

/** A client's required version, linked to its page */
export function VersionLink({ client, version }: { client: string; version: string }): JSX.Element {
  return (
    <Link
      to="/ethereum/clients/$client/$version"
      params={{ client, version }}
      className="font-mono text-xs/5 font-medium text-foreground underline decoration-foreground-25 underline-offset-4 hover:decoration-foreground"
    >
      {version}
    </Link>
  );
}
