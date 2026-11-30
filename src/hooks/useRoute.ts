/**
 * Tool routing for the app: turn a free-text request into a ranked bundle of
 * MCP servers/tools (`POST /route`), and drive sign-in for any server whose
 * auth the caller does not yet satisfy — reusing the same login-window helper
 * as the endpoint playground.
 */
import { useCallback, useMemo, useState } from 'react';
import { useRaidrRoute } from '@sudobility/raidr_client';
import type {
  RouteRequest,
  RouteResult,
  RouteServerGroup,
} from '@sudobility/raidr_types';
import type { NetworkClient } from '@sudobility/types';
import { openLoginWindow } from '../utils/credentials';

export interface UseRouteOptions {
  networkClient: NetworkClient;
  baseUrl: string;
  /** An entity API key for a developer caller; a signed-in user's token rides on the client. */
  apiKey?: string;
}

export interface UseRouteResult {
  /** Route a request; resolves to the ranked bundle (also stored on `result`). */
  route: (request: string, originHints?: string[]) => Promise<RouteResult>;
  /** The latest bundle, or undefined before the first route. */
  result: RouteResult | undefined;
  /** Server groups whose auth the caller does not yet satisfy (prompt sign-in). */
  unsatisfied: RouteServerGroup[];
  /** Open the sign-in window for a server group (uses its `auth.domain`). */
  signIn: (server: RouteServerGroup) => void;
  isPending: boolean;
  error: Error | null;
}

export function useRoute(options: UseRouteOptions): UseRouteResult {
  const { networkClient, baseUrl, apiKey } = options;
  const mutation = useRaidrRoute(networkClient, baseUrl);
  const [result, setResult] = useState<RouteResult | undefined>(undefined);

  const route = useCallback(
    async (request: string, originHints?: string[]): Promise<RouteResult> => {
      const body: RouteRequest = {
        query: request,
        ...(originHints && originHints.length > 0 ? { originHints } : {}),
      };
      const response = await mutation.mutateAsync({
        data: body,
        ...(apiKey ? { apiKey } : {}),
      });
      if (!response.success || response.data == null) {
        throw new Error(response.error || 'Routing failed');
      }
      setResult(response.data);
      return response.data;
    },
    [mutation, apiKey]
  );

  const unsatisfied = useMemo(
    () => (result?.servers ?? []).filter(s => !s.auth.satisfied),
    [result]
  );

  const signIn = useCallback((server: RouteServerGroup) => {
    if (server.auth.domain) openLoginWindow(server.auth.domain);
  }, []);

  return {
    route,
    result,
    unsatisfied,
    signIn,
    isPending: mutation.isPending,
    error: (mutation.error as Error | null) ?? null,
  };
}
