/**
 * Tool routing for the app: turn a free-text request into a ranked bundle of
 * API manifests/tools (`POST /route`), and drive sign-in for any server whose
 * auth the caller does not yet satisfy — reusing the exact login machinery as
 * the endpoint playground: the {@link LoginWindowState} state machine,
 * `openLoginWindow` (a group's `auth.domain` maps straight onto it),
 * `watchWindowClosed`, and `createCredentialStore` (per-host token memory).
 */
import { useCallback, useMemo, useRef, useState } from 'react';
import { useRaidrRoute } from '@sudobility/raidr_client';
import type {
  RouteRequest,
  RouteResult,
  RouteServerGroup,
} from '@sudobility/raidr_types';
import type { NetworkClient } from '@sudobility/types';
import {
  createCredentialStore,
  type CredentialKind,
  type CredentialStore,
  openLoginWindow,
  watchWindowClosed,
} from '../utils/credentials';
import type { LoginWindowState } from './useEndpointPlayground';

/** The credential a server group's auth needs (an application key vs a user token). */
function credentialKind(server: RouteServerGroup): CredentialKind {
  return server.auth.credentialType === 'api_key' ||
    server.auth.style === 'query'
    ? 'api_key'
    : 'user';
}

export interface UseRouteOptions {
  networkClient: NetworkClient;
  baseUrl: string;
  /** An entity API key for a developer caller; a signed-in user's token rides on the client. */
  apiKey?: string;
  /** Per-host token memory; defaults to the browser localStorage store. */
  credentialStore?: CredentialStore;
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
  /** Sign-in window state per apiHost (`idle` until `signIn` is called). */
  loginWindow: Record<string, LoginWindowState>;
  /** Remember the token the user pasted for a host (per-host, browser only). */
  rememberToken: (server: RouteServerGroup, token: string) => void;
  /** A remembered credential for a host, or null. */
  tokenFor: (server: RouteServerGroup) => string | null;
  isPending: boolean;
  error: Error | null;
}

export function useRoute(options: UseRouteOptions): UseRouteResult {
  const { networkClient, baseUrl, apiKey } = options;
  const mutation = useRaidrRoute(networkClient, baseUrl);
  const [result, setResult] = useState<RouteResult | undefined>(undefined);
  const [loginWindow, setLoginWindow] = useState<
    Record<string, LoginWindowState>
  >({});
  const store = useMemo(
    () => options.credentialStore ?? createCredentialStore(),
    [options.credentialStore]
  );
  const stopWatching = useRef<Record<string, (() => void) | undefined>>({});

  const setWindowState = useCallback(
    (apiHost: string, state: LoginWindowState) =>
      setLoginWindow(prev => ({ ...prev, [apiHost]: state })),
    []
  );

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

  const signIn = useCallback(
    (server: RouteServerGroup) => {
      if (!server.auth.domain) return;
      const apiHost = server.apiHost;
      stopWatching.current[apiHost]?.();
      const win = openLoginWindow(server.auth.domain);
      if (!win) return;
      setWindowState(apiHost, 'open');
      stopWatching.current[apiHost] = watchWindowClosed(win, () => {
        stopWatching.current[apiHost] = undefined;
        setWindowState(apiHost, 'closed');
      });
    },
    [setWindowState]
  );

  const rememberToken = useCallback(
    (server: RouteServerGroup, token: string) => {
      store.set(server.apiHost, credentialKind(server), token);
      setWindowState(server.apiHost, 'captured');
    },
    [store, setWindowState]
  );

  const tokenFor = useCallback(
    (server: RouteServerGroup) =>
      store.get(server.apiHost, credentialKind(server)),
    [store]
  );

  return {
    route,
    result,
    unsatisfied,
    signIn,
    loginWindow,
    rememberToken,
    tokenFor,
    isPending: mutation.isPending,
    error: (mutation.error as Error | null) ?? null,
  };
}
