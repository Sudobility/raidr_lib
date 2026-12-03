import { describe, expect, it } from 'vitest';
import {
  API_KEY_PLACEHOLDER,
  buildConnectConfigs,
  CREDENTIAL_VAR,
  manifestServerName,
  shellQuote,
  SITE_TOKEN_PLACEHOLDER,
  utcpManualUrl,
} from './connectConfigs';

const base = {
  apiHost: 'api.example.com',
  apiBaseUrl: 'https://api.raidr.app/',
};

describe('connectConfigs (UTCP)', () => {
  it('derives a safe provider name', () => {
    expect(manifestServerName('api.example.com')).toBe('raidr-api-example-com');
    expect(manifestServerName('localhost:8123')).toBe('raidr-localhost-8123');
  });

  it('builds the gated manual URL (trailing slash trimmed, host encoded)', () => {
    expect(utcpManualUrl('https://api.raidr.app/', 'api.example.com')).toBe(
      'https://api.raidr.app/api/v1/apis/api.example.com/utcp'
    );
  });

  it('fetches the manual with the raidr key; the site token is a client variable', () => {
    const c = buildConnectConfigs({
      ...base,
      apiKey: 'raidr_abc',
      siteToken: 'site123',
    });
    expect(c.manualUrl).toBe(
      'https://api.raidr.app/api/v1/apis/api.example.com/utcp'
    );
    expect(c.fetchHeaders).toEqual({ Authorization: 'Bearer raidr_abc' });
    expect(c.curl).toBe(
      "curl 'https://api.raidr.app/api/v1/apis/api.example.com/utcp' -H 'Authorization: Bearer raidr_abc'"
    );
    expect(c.credentialVar).toBe(CREDENTIAL_VAR);

    const cfg = JSON.parse(c.clientConfig);
    const template = cfg.manual_call_templates[0];
    expect(template.url).toBe(c.manualUrl);
    expect(template.call_template_type).toBe('http');
    expect(template.auth).toEqual({
      auth_type: 'api_key',
      api_key: 'Bearer raidr_abc',
      var_name: 'Authorization',
      location: 'header',
    });
    // The upstream credential is a client variable, never sent to raidr.
    expect(cfg.variables).toEqual({ [CREDENTIAL_VAR]: 'site123' });
  });

  it('uses space-free placeholders and drops the credential variable when the API needs none', () => {
    const c = buildConnectConfigs(base);
    expect(c.fetchHeaders.Authorization).toBe(`Bearer ${API_KEY_PLACEHOLDER}`);
    expect(JSON.parse(c.clientConfig).variables).toEqual({
      [CREDENTIAL_VAR]: SITE_TOKEN_PLACEHOLDER,
    });

    const open = buildConnectConfigs({ ...base, needsSiteToken: false });
    expect(open.credentialVar).toBeNull();
    expect(JSON.parse(open.clientConfig).variables).toBeUndefined();
  });

  it('shell-quotes a manual URL / key with special characters', () => {
    expect(shellQuote("a$b`c'd")).toBe(`'a$b\`c'\\''d'`);
    const c = buildConnectConfigs({ ...base, apiKey: "raidr_x'y" });
    expect(c.curl).toContain("Authorization: Bearer raidr_x'\\''y");
  });
});
