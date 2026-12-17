/**
 * Placeholder data for a Bridges query: the previous result while the next loads, such as after the day rolls over,
 * but never another network's. Every Bridges query key has the network third.
 */
export function samePlaceholder(network: string | undefined) {
  return <T>(previous: T | undefined, previousQuery: { queryKey: readonly unknown[] } | undefined): T | undefined =>
    previousQuery?.queryKey[2] === network ? previous : undefined;
}
