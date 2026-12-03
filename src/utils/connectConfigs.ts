/**
 * @fileoverview Connection snippets for a host's UTCP manual.
 *
 * raidr serves a UTCP manual per API host; a UTCP client reads the manual and
 * calls the upstream API itself (raidr is not in the per-call path). Two
 * credentials live in two different places:
 * - the user's raidr entity API key (`Authorization: Bearer raidr_…`) — used
 *   once to FETCH the gated manual from raidr;
 * - the user's own token for the upstream site — supplied to the UTCP client as
 *   the variable the manual's auth descriptor references (`${API_KEY}`), and
 *   sent by the client straight to the site, never to raidr.
 * Values the user has not entered yet appear as space-free placeholders.
 */

/** The variable the raidr-projected manual injects the upstream credential into. */
export const CREDENTIAL_VAR = 'API_KEY';

/** Inputs for `buildConnectConfigs`. */
export interface ConnectConfigsInput {
  apiHost: string;
  /** raidr_api (or the gateway) base, e.g. https://api.raidr.app */
  apiBaseUrl: string;
  /** Name the UTCP client shows for this provider; defaults to manifestServerName(apiHost). */
  serverName?: string;
  /** The user's raidr entity API key (`raidr_...`); a placeholder when absent. */
  apiKey?: string;
  /** The user's token for the upstream site; a placeholder when absent. */
  siteToken?: string;
  /**
   * Whether the upstream API needs a site token (manifest auth style other
   * than "none"). When false the credential variable is left out entirely.
   */
  needsSiteToken?: boolean;
}

/** Copy-ready snippets; every JSON is pretty-printed with 2 spaces. */
export interface ConnectConfigs {
  /** The UTCP manual URL (`${apiBaseUrl}/api/v1/apis/${apiHost}/utcp`), GET, gated. */
  manualUrl: string;
  /** Headers used to FETCH the manual: the raidr API key. */
  fetchHeaders: Record<string, string>;
  /** A `curl` that fetches the manual. */
  curl: string;
  /** A UTCP client config (JSON) that registers this manual as a provider. */
  clientConfig: string;
  /**
   * The variable the manual injects the upstream credential into — set it to
   * the site token in your UTCP client. Null when the API needs no credential.
   */
  credentialVar: string | null;
}

/** Shown until the user pastes their raidr API key. */
export const API_KEY_PLACEHOLDER = 'raidr_YOUR_API_KEY';
/** Shown until the user types their site token. */
export const SITE_TOKEN_PLACEHOLDER = 'YOUR_SITE_TOKEN';

/** `api.example.com` → `raidr-api-example-com` */
export function manifestServerName(apiHost: string): string {
  return `raidr-${apiHost
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')}`;
}

/** Quote a value for a POSIX shell: single quotes, with embedded ones escaped. */
export function shellQuote(value: string): string {
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

/** The UTCP manual URL for one host on the given base. */
export function utcpManualUrl(apiBaseUrl: string, apiHost: string): string {
  return `${apiBaseUrl.replace(/\/+$/, '')}/api/v1/apis/${encodeURIComponent(
    apiHost
  )}/utcp`;
}

/** All connection snippets for one API host; missing credentials become placeholders. */
export function buildConnectConfigs(
  input: ConnectConfigsInput
): ConnectConfigs {
  const manualUrl = utcpManualUrl(input.apiBaseUrl, input.apiHost);
  const name = input.serverName ?? manifestServerName(input.apiHost);
  const apiKey = input.apiKey?.trim() || API_KEY_PLACEHOLDER;
  const siteToken = input.siteToken?.trim() || SITE_TOKEN_PLACEHOLDER;
  const needsSiteToken = input.needsSiteToken ?? true;

  const fetchHeaders: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
  };

  const curl = `curl ${shellQuote(manualUrl)} -H ${shellQuote(
    `Authorization: Bearer ${apiKey}`
  )}`;

  // A UTCP client registers a manual via a "manual call template": where to
  // fetch it (with the raidr key) and, via `variables`, the upstream
  // credential the manual references.
  const config: {
    manual_call_templates: Array<Record<string, unknown>>;
    variables?: Record<string, string>;
  } = {
    manual_call_templates: [
      {
        name,
        call_template_type: 'http',
        http_method: 'GET',
        url: manualUrl,
        auth: {
          auth_type: 'api_key',
          api_key: `Bearer ${apiKey}`,
          var_name: 'Authorization',
          location: 'header',
        },
      },
    ],
  };
  if (needsSiteToken) config.variables = { [CREDENTIAL_VAR]: siteToken };

  return {
    manualUrl,
    fetchHeaders,
    curl,
    clientConfig: JSON.stringify(config, null, 2),
    credentialVar: needsSiteToken ? CREDENTIAL_VAR : null,
  };
}
