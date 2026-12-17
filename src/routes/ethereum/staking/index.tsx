import { createFileRoute } from '@tanstack/react-router';
import { createRedirect } from '@/utils/redirect';

/**
 * /ethereum/staking/ is a section with no page of its own; it opens /ethereum/staking/overview.
 */
export const Route = createFileRoute('/ethereum/staking/')(createRedirect('/ethereum/staking/overview'));
