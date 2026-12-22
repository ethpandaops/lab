import { type JSX, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { useConfig } from '@/hooks/useConfig';
import { useBounds } from '@/hooks/useBounds';
import type { Network } from '@/hooks/useNetwork';
import { NetworkContext, type NetworkContextValue } from '@/contexts/NetworkContext';
import { client } from '@/api/client.gen';
import { BASE_URL, PATH_PREFIX } from '@/utils/api-config';
import { createNetworkQueryClient, isNetworkFree } from '@/utils/query-client';

interface NetworkProviderProps {
  children: ReactNode;
}

/**
 * Internal component that fetches bounds data for the current network.
 * This runs at the app-wide level to keep bounds fresh in the cache.
 */
function BoundsLoader(): null {
  useBounds(); // Fetch and cache bounds, don't use the data here
  return null;
}

/**
 * Provider component that manages network state across the application.
 *
 * This provider:
 * - Fetches available networks from the config
 * - Defaults to "mainnet" if available, otherwise the first network
 * - Persists network selection in URL query parameters (for shareable links)
 * - Provides network context to all child components, and a query client that keeps each network's data apart
 *
 * @example
 * ```tsx
 * <NetworkProvider>
 *   <App />
 * </NetworkProvider>
 * ```
 */
export function NetworkProvider({ children }: NetworkProviderProps): JSX.Element | null {
  const queryClient = useQueryClient();
  const { data: config, isLoading } = useConfig();
  const networks = useMemo(() => config?.networks ?? [], [config?.networks]);

  // Router hooks - will be called but may not work in Storybook
  // The warnings in Storybook are expected and don't break functionality
  const navigate = useNavigate();
  const search = useSearch({ strict: false });
  const hasRouter = navigate !== undefined && search !== undefined;

  const [currentNetwork, setCurrentNetwork] = useState<Network | null>(null);

  // Use ref to avoid stale closures in the interceptor
  const currentNetworkRef = useRef<Network | null>(null);

  // Keep ref in sync with state
  useEffect(() => {
    currentNetworkRef.current = currentNetwork;
  }, [currentNetwork]);

  // Set up request interceptor to rewrite CBT URLs to the current network (only once). lab-backend's own routes go
  // through the lab-api client, which names the network itself.
  useEffect(() => {
    const interceptor = client.interceptors.request.use(async request => {
      if (!currentNetworkRef.current) {
        return request;
      }

      // Only rewrite if network is not already in the path
      const url = new URL(request.url);
      const expectedPath = `${BASE_URL}${PATH_PREFIX}/${currentNetworkRef.current.name}/`;
      if (!url.pathname.startsWith(expectedPath)) {
        url.pathname = url.pathname.replace(`${BASE_URL}${PATH_PREFIX}/`, expectedPath);

        // Create new request with rewritten URL
        request = new Request(url.toString(), request);
      }

      return request;
    });

    return () => client.interceptors.request.eject(interceptor);
  }, []); // Only run once on mount - ref will always have latest value

  // Initialize current network from URL params or default, as soon as the networks load
  if (!currentNetwork && networks.length > 0) {
    const urlNetworkName = search.network;
    let initialNetwork: Network | undefined;

    if (urlNetworkName) {
      initialNetwork = networks.find(n => n.name === urlNetworkName);
    }

    if (!initialNetwork) {
      // Default to mainnet if it exists, otherwise first network
      initialNetwork = networks.find(n => n.name === 'mainnet') ?? networks[0];
    }

    if (initialNetwork) {
      setCurrentNetwork(initialNetwork);
    }
  }

  // Once the network is initialized, update URL to match it (only if router is available)
  const isUrlInitializedRef = useRef(false);
  useEffect(() => {
    if (!currentNetwork || isUrlInitializedRef.current) return;
    isUrlInitializedRef.current = true;

    // Remove network param for mainnet (it's the default)
    // Add/update network param for non-mainnet networks
    if (hasRouter) {
      const shouldHaveParam = currentNetwork.name !== 'mainnet';
      const hasParam = search.network !== undefined;

      if (shouldHaveParam && search.network !== currentNetwork.name) {
        // Non-mainnet network: add/update the param
        navigate({
          to: '.',
          search: prev => ({ ...prev, network: currentNetwork.name }),
          replace: true,
        });
      } else if (!shouldHaveParam && hasParam) {
        // Mainnet: remove the param by setting to undefined
        navigate({
          to: '.',
          search: prev => ({ ...prev, network: undefined }),
          replace: true,
        });
      }
    }
  }, [currentNetwork, search.network, navigate, hasRouter]);

  // The same key is another query on another network, so a switch never shows the previous network's data
  const networkName = currentNetwork?.name;
  const networkClient = useMemo(
    () => (networkName === undefined ? null : createNetworkQueryClient(queryClient, networkName)),
    [queryClient, networkName]
  );

  // Switch network and record the choice in the URL
  const selectNetwork = useCallback(
    (network: Network): void => {
      // Requests go to the current network, so a read still running would put the new network's rows under the old one
      void queryClient.cancelQueries({ predicate: query => !isNetworkFree(query.queryKey) });
      currentNetworkRef.current = network;
      setCurrentNetwork(network);

      // Only add network param for non-mainnet networks (if router is available)
      if (hasRouter) {
        if (network.name === 'mainnet') {
          // Remove the network param for mainnet (it's the default)
          // Use undefined to explicitly remove the param
          navigate({
            to: '.',
            search: prev => ({ ...prev, network: undefined }),
          });
        } else {
          // Add/update network param for non-mainnet networks
          navigate({
            to: '.',
            search: { network: network.name },
          });
        }
      }
    },
    [navigate, hasRouter, queryClient]
  );

  const value: NetworkContextValue = useMemo(
    () => ({
      currentNetwork,
      setCurrentNetwork: selectNetwork,
      networks,
      isLoading,
    }),
    [currentNetwork, selectNetwork, networks, isLoading]
  );

  // Block rendering until network is initialized to prevent race condition
  if (!networkClient) {
    return null;
  }

  return (
    <NetworkContext value={value}>
      <QueryClientProvider client={networkClient}>
        <BoundsLoader />
        {children}
      </QueryClientProvider>
    </NetworkContext>
  );
}
