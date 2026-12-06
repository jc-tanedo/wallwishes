import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DEFAULT_SERVER_URL,
  normalizeServerBaseUrl,
  parseAdminQrOrLink,
  parseSessionInput,
} from '@/lib/url';

describe('normalizeServerBaseUrl', () => {
  it('exposes the default hosted server URL', () => {
    assert.equal(DEFAULT_SERVER_URL, 'https://app.jczr.dev/wallwishes');
  });

  it('rejects empty, relative, credentialed, or non-HTTP(S) URLs', () => {
    for (const bad of [
      '',
      '   ',
      '/wallwishes',
      'javascript:alert(1)',
      'ftp://app.jczr.dev/wallwishes',
      'file:///etc/passwd',
      'data:text/html,hello',
      'https://',
      'https://user:pass@app.jczr.dev/wallwishes',
      'https://user@app.jczr.dev/wallwishes',
      'not a valid host',
    ]) {
      const res = normalizeServerBaseUrl(bad);
      assert.equal(res.ok, false, `Expected failure for ${JSON.stringify(bad)}`);
    }
  });

  it('defaults schemeless public hosts to HTTPS and strips trailing slash, query, and hash', () => {
    assert.deepEqual(normalizeServerBaseUrl('  app.jczr.dev/wallwishes/?foo=1#bar  '), {
      ok: true,
      baseUrl: 'https://app.jczr.dev/wallwishes',
      isPlainHttp: false,
      isPrivateNetwork: false,
    });
    assert.deepEqual(normalizeServerBaseUrl('https://walls.example.com/'), {
      ok: true,
      baseUrl: 'https://walls.example.com',
      isPlainHttp: false,
      isPrivateNetwork: false,
    });
    assert.deepEqual(normalizeServerBaseUrl('172.15.0.1:3000/'), {
      ok: true,
      baseUrl: 'https://172.15.0.1:3000',
      isPlainHttp: false,
      isPrivateNetwork: false,
    });
    assert.deepEqual(normalizeServerBaseUrl('172.32.0.1'), {
      ok: true,
      baseUrl: 'https://172.32.0.1',
      isPlainHttp: false,
      isPrivateNetwork: false,
    });
  });

  it('defaults schemeless private/local hosts to HTTP and marks isPrivateNetwork', () => {
    for (const [input, expected] of [
      ['localhost:3000', 'http://localhost:3000'],
      ['localhost:3000/wallwishes/', 'http://localhost:3000/wallwishes'],
      ['127.0.0.1:8080', 'http://127.0.0.1:8080'],
      ['[::1]:3000', 'http://[::1]:3000'],
      ['10.0.0.42:3000', 'http://10.0.0.42:3000'],
      ['192.168.1.50', 'http://192.168.1.50'],
      ['172.16.0.1:3000', 'http://172.16.0.1:3000'],
      ['172.31.255.254', 'http://172.31.255.254'],
      ['wall.local:8080/wallwishes', 'http://wall.local:8080/wallwishes'],
    ]) {
      assert.deepEqual(normalizeServerBaseUrl(input), {
        ok: true,
        baseUrl: expected,
        isPlainHttp: true,
        isPrivateNetwork: true,
      });
    }
  });

  it('preserves explicit HTTP on public hosts while flagging isPlainHttp', () => {
    assert.deepEqual(normalizeServerBaseUrl('http://walls.example.com/'), {
      ok: true,
      baseUrl: 'http://walls.example.com',
      isPlainHttp: true,
      isPrivateNetwork: false,
    });
  });
});

describe('parseAdminQrOrLink', () => {
  it('returns null for empty or non-session inputs', () => {
    assert.equal(parseAdminQrOrLink(''), null);
    assert.equal(parseAdminQrOrLink('   '), null);
    assert.equal(parseAdminQrOrLink('https://app.jczr.dev/wallwishes'), null);
    assert.equal(parseAdminQrOrLink('ftp://app.jczr.dev/s/abc12345/admin'), null);
    assert.equal(parseAdminQrOrLink('javascript:alert(1)'), null);
    assert.equal(parseAdminQrOrLink('wallwishes://unknown/abc12345'), null);
  });

  it('parses bare session IDs', () => {
    assert.deepEqual(parseAdminQrOrLink('  ABC12345  '), {
      sessionId: 'abc12345',
    });
  });

  it('parses root and subpath HTTP(S) URLs and extracts baseUrl and adminToken', () => {
    assert.deepEqual(
      parseAdminQrOrLink('https://walls.example.com/s/ABC12345/admin?token=sec-tok'),
      {
        baseUrl: 'https://walls.example.com',
        sessionId: 'abc12345',
        adminToken: 'sec-tok',
      }
    );

    assert.deepEqual(
      parseAdminQrOrLink('https://app.jczr.dev/wallwishes/s/abc12345/admin?token=tok123'),
      {
        baseUrl: 'https://app.jczr.dev/wallwishes',
        sessionId: 'abc12345',
        adminToken: 'tok123',
      }
    );

    assert.deepEqual(
      parseAdminQrOrLink('app.jczr.dev/wallwishes/s/abc12345/admin?token=tok'),
      {
        baseUrl: 'https://app.jczr.dev/wallwishes',
        sessionId: 'abc12345',
        adminToken: 'tok',
      }
    );

    assert.deepEqual(
      parseAdminQrOrLink('localhost:3000/s/abc12345/admin?token=tok'),
      {
        baseUrl: 'http://localhost:3000',
        sessionId: 'abc12345',
        adminToken: 'tok',
      }
    );
  });

  it('leaves baseUrl undefined for bare relative /s/... links', () => {
    const parsed = parseAdminQrOrLink('/s/abc12345/admin?token=reltok');
    assert.ok(parsed);
    assert.equal(parsed.baseUrl, undefined);
    assert.equal(parsed.sessionId, 'abc12345');
    assert.equal(parsed.adminToken, 'reltok');
  });

  it('parses wallwishes:// deep links and normalizes optional server parameter', () => {
    assert.deepEqual(
      parseAdminQrOrLink(
        'wallwishes://s/ABC12345/admin?token=deep-tok&server=https%3A%2F%2Fapp.jczr.dev%2Fwallwishes%2F'
      ),
      {
        baseUrl: 'https://app.jczr.dev/wallwishes',
        sessionId: 'abc12345',
        adminToken: 'deep-tok',
      }
    );

    assert.deepEqual(
      parseAdminQrOrLink('wallwishes:///s/abc12345/admin?token=triple-tok'),
      {
        sessionId: 'abc12345',
        adminToken: 'triple-tok',
      }
    );

    assert.deepEqual(
      parseAdminQrOrLink(
        'wallwishes://open?server=localhost%3A3000%2Fwallwishes&sessionId=XYZ98765&token=open-tok'
      ),
      {
        baseUrl: 'http://localhost:3000/wallwishes',
        sessionId: 'xyz98765',
        adminToken: 'open-tok',
      }
    );

    // Invalid server param is ignored rather than leaking bad schemes
    const badServer = parseAdminQrOrLink(
      'wallwishes://open?server=javascript%3Aalert(1)&sessionId=abc12345&token=tok'
    );
    assert.deepEqual(badServer, {
      sessionId: 'abc12345',
      adminToken: 'tok',
    });
  });

  it('preserves existing parseSessionInput behavior', () => {
    assert.deepEqual(parseSessionInput('/wallwishes/s/abc12345/admin?token=tok1'), {
      sessionId: 'abc12345',
      adminToken: 'tok1',
    });
    assert.deepEqual(parseSessionInput('abc12345'), {
      sessionId: 'abc12345',
    });
  });
});
