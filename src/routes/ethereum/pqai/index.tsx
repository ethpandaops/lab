import { createFileRoute } from '@tanstack/react-router';
import { createRedirect } from '@/utils/redirect';

/**
 * /ethereum/pqai/ is a section with no page of its own; it opens /ethereum/pqai/readiness.
 */
export const Route = createFileRoute('/ethereum/pqai/')(createRedirect('/ethereum/pqai/readiness'));
