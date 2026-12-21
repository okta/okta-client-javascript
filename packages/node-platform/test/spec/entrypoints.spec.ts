// defined in jest.config.js
declare const __PKG_NAME__: string;
declare const __PKG_VERSION__: string;


describe('entry points', () => {
  afterEach(() => {
    jest.resetModules();
  });

  describe('default export (index.ts)', () => {
    it('re-exports the auth-foundation public API', async () => {
      const module = await import('src/index');
      expect(module).toMatchObject({
        Credential: expect.any(Function),
        OAuth2Client: expect.any(Function),
        TokenOrchestrator: expect.any(Function),
        FetchClient: expect.any(Function),
        PlatformDefaults: expect.any(Object),
      });
    });

    it('registers the Node.js platform defaults', async () => {
      const module = await import('src/index');
      expect(module.Platform.TimeCoordinator).toBe(module.PlatformDefaults.TimeCoordinator);
      expect(module.Platform.DPoPSigningAuthority).toBe(module.PlatformDefaults.DPoPSigningAuthority);
      expect(module.Platform.DPoPNonceCache).toBe(module.PlatformDefaults.DPoPNonceCache);
    });

    it('appends the package name and version to the Okta user agent', async () => {
      const module = await import('src/index');
      const client = new module.OAuth2Client({
        baseURL: 'https://fake.okta.com',
        clientId: 'fake',
        scopes: 'openid',
      });
      expect(client.defaultHeaders['X-Okta-User-Agent-Extended']).toContain(`${__PKG_NAME__}/${__PKG_VERSION__}`);
    });
  });

  describe('core export (core.ts)', () => {
    it('re-exports the auth-foundation public API, without platform defaults', async () => {
      const module = await import('src/core');
      expect(module).toMatchObject({
        Credential: expect.any(Function),
        OAuth2Client: expect.any(Function),
        TokenOrchestrator: expect.any(Function),
        FetchClient: expect.any(Function),
      });
      expect(module).not.toHaveProperty('PlatformDefaults');
    });

    it('does NOT register platform defaults', async () => {
      const module = await import('src/core');
      expect(module.PlatformRegistryError).toEqual(expect.any(Function));
      expect(() => module.Platform.TimeCoordinator).toThrow(module.PlatformRegistryError);
      expect(() => module.Platform.DPoPSigningAuthority).toThrow(module.PlatformRegistryError);
    });
  });
});
