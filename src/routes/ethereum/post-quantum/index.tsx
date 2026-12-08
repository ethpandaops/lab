import { createFileRoute } from '@tanstack/react-router';
import { createRedirect } from '@/utils/redirect';

/**
 * /ethereum/post-quantum/ is a section with no page of its own; it opens /ethereum/post-quantum/readiness.
 */
export const Route = createFileRoute('/ethereum/post-quantum/')(createRedirect('/ethereum/post-quantum/readiness'));
