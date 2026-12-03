/**
 * Everything the manifest detail page needs from one hook: the manifest, tools
 * split by effect, the companion skill and connection snippets.
 */
import { useMemo } from 'react';
import {
  useRaidrManifest,
  useRaidrManifestSummary,
  useRaidrSkill,
} from '@sudobility/raidr_client';
import type {
  ApiManifest,
  ApiManifestRecord,
  ApiManifestSummary,
  ApiManifestTool,
  Skill,
} from '@sudobility/raidr_types';
import type { NetworkClient } from '@sudobility/types';
import {
  buildConnectConfigs,
  type ConnectConfigs,
} from '../utils/connectConfigs';
import { isMutatingTool } from '../utils/tools';
import { detailState } from '../utils/errors';

/** Inputs for {@link useManifest}. */
export interface UseManifestOptions {
  networkClient: NetworkClient;
  baseUrl: string;
  apiHost: string;
  /**
   * Whether a user is signed in. The full manifest needs auth, so it is only
   * requested when true; signed out, the hook returns the public summary and
   * `requiresSignIn: true`.
   */
  isAuthenticated: boolean;
  /** User-entered raidr API key for the connection snippets; never sent anywhere. */
  apiKey?: string;
  /** User-entered site token for the connection snippets; never sent anywhere. */
  siteToken?: string;
}

/** What {@link useManifest} returns. */
export interface UseManifestResult {
  /** Public top-level info; available signed in or out. */
  summary: ApiManifestSummary | null;
  /** The full row with manifest; null while signed out. */
  record: ApiManifestRecord | null;
  manifest: ApiManifest | null;
  tools: ApiManifestTool[];
  /** Tools for which `isMutatingTool` is false. */
  readTools: ApiManifestTool[];
  /** Tools that change upstream state (non-GET or described `mutates:`). */
  writeTools: ApiManifestTool[];
  /** The companion skill, when one has been published. */
  skill: Skill | null;
  connect: ConnectConfigs;
  /** Signed out: show the summary and a sign-in prompt instead of details. */
  requiresSignIn: boolean;
  isLoading: boolean;
  /** True only when the API answered that no API manifest exists for this host. */
  notFound: boolean;
  /** A failure other than not-found, such as the API being unreachable. */
  error: Error | null;
}

/**
 * One API manifest for its detail page. The public summary is always loaded (for the
 * header and the 404 decision); the full manifest only when signed in.
 */
export function useManifest(options: UseManifestOptions): UseManifestResult {
  const {
    networkClient,
    baseUrl,
    apiHost,
    isAuthenticated,
    apiKey,
    siteToken,
  } = options;
  const summaryQuery = useRaidrManifestSummary(
    networkClient,
    baseUrl,
    apiHost,
    {
      retry: false,
    }
  );
  const manifestQuery = useRaidrManifest(networkClient, baseUrl, apiHost, {
    retry: false,
    enabled: isAuthenticated,
  });
  const skillQuery = useRaidrSkill(networkClient, baseUrl, apiHost);

  const summary = summaryQuery.data?.data ?? null;
  const record = isAuthenticated ? (manifestQuery.data?.data ?? null) : null;
  const manifest = record?.manifest ?? null;
  const tools = useMemo(() => manifest?.tools ?? [], [manifest]);
  const readTools = useMemo(
    () => tools.filter(t => !isMutatingTool(t)),
    [tools]
  );
  const writeTools = useMemo(() => tools.filter(isMutatingTool), [tools]);
  const connect = useMemo(
    () =>
      buildConnectConfigs({
        apiHost,
        apiBaseUrl: baseUrl,
        needsSiteToken: manifest ? manifest.auth.style !== 'none' : true,
        ...(apiKey ? { apiKey } : {}),
        ...(siteToken ? { siteToken } : {}),
      }),
    [apiHost, baseUrl, apiKey, siteToken, manifest]
  );

  // Existence comes from the public summary; auth failures on the full query
  // are not "not found".
  const summaryState = detailState({
    ...summaryQuery,
    enabled: apiHost.length > 0,
  });
  const fullState = isAuthenticated
    ? detailState({ ...manifestQuery, enabled: apiHost.length > 0 })
    : { notFound: false, error: null };

  return {
    summary,
    record,
    manifest,
    tools,
    readTools,
    writeTools,
    skill: skillQuery.data?.data ?? null,
    connect,
    requiresSignIn: !isAuthenticated,
    isLoading:
      summaryQuery.isLoading || (isAuthenticated && manifestQuery.isLoading),
    notFound: summaryState.notFound,
    error: summaryState.error ?? fullState.error,
  };
}
