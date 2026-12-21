import { createFileRoute, redirect } from '@tanstack/react-router';

/**
 * Legacy redirect: /ethereum/post-quantum/* → /ethereum/pqai/*, keeping the search and hash.
 */
export const Route = createFileRoute('/ethereum/post-quantum/$')({
  beforeLoad: ({ params, location }) => {
    throw redirect({
      href: `/ethereum/pqai/${params._splat ?? ''}${location.searchStr}${location.hash ? `#${location.hash}` : ''}`,
      replace: true,
    });
  },
});
