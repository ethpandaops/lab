import { createFileRoute } from '@tanstack/react-router';
import { createRedirect } from '@/utils/redirect';

/**
 * /ethereum/bridges/ is a section with no page of its own; it opens /ethereum/bridges/overview.
 */
export const Route = createFileRoute('/ethereum/bridges/')(createRedirect('/ethereum/bridges/overview'));
