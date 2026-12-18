import { describe, expect, it } from 'vitest';
import { createMemoryHistory, createRouter } from '@tanstack/react-router';

import { routeTree } from '@/routeTree.gen';

const router = createRouter({ routeTree, history: createMemoryHistory() });
const leafRoute = (path: string): string | undefined => router.matchRoutes(path, {}).at(-1)?.routeId;

describe('entity and operator routes', () => {
  it('opens an entity named "operator" as an entity, and an operator below it', () => {
    expect(leafRoute('/ethereum/entities/operator')).toBe('/ethereum/entities/$entity');
    expect(leafRoute('/ethereum/entities/lido')).toBe('/ethereum/entities/$entity');
    expect(leafRoute('/ethereum/entities/operator/figment')).toBe('/ethereum/entities/operator/$operator');
  });
});
