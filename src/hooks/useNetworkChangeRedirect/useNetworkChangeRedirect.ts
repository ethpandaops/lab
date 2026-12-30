import { useEffect, useRef } from 'react';
import { useRouter, useNavigate, useSearch } from '@tanstack/react-router';

/** The network a URL without a network param is on */
const DEFAULT_NETWORK = 'mainnet';

/**
 * Hook that automatically redirects to a specified path when the network search parameter changes.
 *
 * This is useful for detail pages (slots, epochs, entities) where the route parameter
 * (e.g., slot number) becomes meaningless when switching networks. For example, mainnet
 * slot 9876543 is not the same as holesky slot 9876543.
 *
 * @param redirectPath - The path to redirect to when network changes. If undefined, no redirect occurs.
 * @param staysOn - Whether the page also exists on the network with this name, so a change to it doesn't redirect.
 *
 * @example
 * ```tsx
 * // In a detail page component
 * export function SlotDetailPage() {
 *   const context = Route.useRouteContext();
 *   useNetworkChangeRedirect(context.redirectOnNetworkChange);
 *   // ... rest of component
 * }
 * ```
 */
export function useNetworkChangeRedirect(redirectPath?: string, staysOn?: (network: string) => boolean): void {
  const router = useRouter();
  const navigate = useNavigate({ from: '/' });
  const search = useSearch({ strict: false });

  // Initialize with current network from URL to avoid false detection on first render
  const currentNetworkFromUrl = (search as Record<string, unknown>)?.network as string | undefined;
  const previousNetworkRef = useRef<string | undefined>(currentNetworkFromUrl);

  useEffect(() => {
    // Early return if not opted in
    if (!redirectPath) {
      return;
    }

    // Subscribe to router navigation events to detect network changes
    const unsubscribe = router.subscribe('onBeforeLoad', event => {
      // Extract network param from the location we're navigating to
      const currentNetwork = (event.toLocation.search as Record<string, unknown>)?.network as string | undefined;

      // The app drops ?network=mainnet from the URL, since no param already means mainnet
      if ((currentNetwork ?? DEFAULT_NETWORK) !== (previousNetworkRef.current ?? DEFAULT_NETWORK)) {
        // Update ref for next comparison
        previousNetworkRef.current = currentNetwork;
        if (staysOn?.(currentNetwork ?? DEFAULT_NETWORK)) return;

        // Navigate to parent path, preserving the new network param
        navigate({
          to: redirectPath,
          search: { network: currentNetwork },
          replace: true, // Use replace to prevent back button issues
        });
      }
    });

    return () => {
      unsubscribe();
    };
  }, [router, navigate, redirectPath, staysOn]);
}
