jest.mock('src/http/oktaUserAgent', () => {
  return {
    __esModule: true,
    getOktaUserAgent: () => 'fake-useragent'
  };
});

import { JWT } from 'src/jwt';
import { Token } from 'src/Token';
import { OAuth2Client } from 'src/oauth2/client';
import { OAuth2Error } from 'src/errors';
import { Platform } from 'src/platform/Platform';

import { mockTokenResponse } from '@repo/jest-helpers/browser/helpers';


interface TestContext {
  [key:string]: any;
}

describe('Token', () => {
  const context: TestContext = {};

  beforeEach(() => {
    context.raw = mockTokenResponse();
    delete context.raw.issuedAt;
  });

  describe('instantiate', () => {
    // NOTE: tests seem to have been written based on flawed .mockReset() behavior
    // Ref: https://github.com/jestjs/jest/pull/14429 and https://github.com/jestjs/jest/issues/13916
    // consider re-introduction once migrated to jest 30 (once released)
    it('should return Token instance with generated id', () => {
      const { raw } = context;
      const { idToken, refreshToken, ...minimum } = raw;

      const randomValuesSpy = jest.spyOn(global.crypto, 'getRandomValues');

      const t1 = new Token(raw);
      expect(t1).toBeInstanceOf(Token);
      expect(t1.id).toBeDefined();
      expect(randomValuesSpy).toHaveBeenCalledTimes(1);
      // randomValuesSpy.mockReset();

      const t2 = new Token({...minimum, idToken});
      expect(t2).toBeInstanceOf(Token);
      expect(t2.id).toBeDefined();
      expect(t2.idToken).toBeInstanceOf(JWT);
      expect(randomValuesSpy).toHaveBeenCalledTimes(2);
      // randomValuesSpy.mockReset();

      const t3 = new Token({...minimum, refreshToken});
      expect(t3).toBeInstanceOf(Token);
      expect(t3.id).toBeDefined();
      expect(randomValuesSpy).toHaveBeenCalledTimes(3);
      // randomValuesSpy.mockReset();

      const t4 = new Token(minimum);
      expect(t4).toBeInstanceOf(Token);
      expect(t4.id).toBeDefined();
      expect(randomValuesSpy).toHaveBeenCalledTimes(4);
    });

    it('should return Token instance with provided id', () => {
      const { raw } = context;
      const { idToken, refreshToken, ...minimum } = raw;

      const id = global.crypto.randomUUID();

      const t1 = new Token({...raw, id});
      expect(t1).toBeInstanceOf(Token);
      expect(t1.id).toEqual(id);

      const t2 = new Token({...minimum, id, idToken});
      expect(t2).toBeInstanceOf(Token);
      expect(t2.id).toEqual(id);

      const t3 = new Token({...minimum, id, refreshToken});
      expect(t3).toBeInstanceOf(Token);
      expect(t3.id).toEqual(id);

      const t4 = new Token({...minimum, id, issuedAt: Date.now()});
      expect(t4).toBeInstanceOf(Token);
      expect(t4.id).toEqual(id);
    });
  });

  describe('statics', () => {
    it('.isEqual', () => {
      const t1 = new Token(mockTokenResponse());
      const t2 = new Token(mockTokenResponse());
      expect(Token.isEqual(t1, t1)).toBe(true);
      expect(Token.isEqual(t1, t2)).toBe(false);
    });

    it('.from', async () => {
      const fetchSpy = global.fetch = jest.fn()
        // happy path (first call)
        .mockResolvedValueOnce(Response.json(mockTokenResponse()))
        // // error path (second call)
        .mockResolvedValueOnce(Response.json({error: 'some oauth2 error'}));

      const client = new OAuth2Client({
        baseURL: 'https://fake.okta.com',
        clientId: 'fake',
        scopes: 'openid email profile',
      });

      jest.spyOn(client, 'openIdConfiguration').mockResolvedValue({
        issuer: 'https://fake.okta.com',
        token_endpoint: 'https://fake.okta.com/token'
      });
      jest.spyOn(client, 'jwks').mockResolvedValue([{ kid: 'foo', alg: 'RS256'}]);
      // cast to any because `validateToken` is a private method
      jest.spyOn(client as any, 'validateToken').mockImplementation((a, b, token) => Promise.resolve(token));

      // happy path
      const t1 = await Token.from('testRefreshToken1', client);
      expect(t1).toBeInstanceOf(Token);
      const firstCall = fetchSpy.mock?.lastCall?.[0];
      expect(firstCall.url).toEqual('https://fake.okta.com/token');
      expect(firstCall.method).toEqual('POST');
      expect(firstCall.headers).toEqual(new Headers({
        'accept': 'application/json',
        'X-Okta-User-Agent-Extended': 'fake-useragent',
        'content-type': 'application/x-www-form-urlencoded;charset=UTF-8'
      }));
      // request.text returns raw request body
      expect(await firstCall.text()).toEqual(new URLSearchParams({
        client_id: 'fake',
        grant_type: 'refresh_token',
        scope: 'openid email profile',
        refresh_token: 'testRefreshToken1'
      }).toString());

      // error path
      await expect(Token.from('testRefreshToken2', client)).rejects.toThrow(new OAuth2Error('some oauth2 error'));
      const secondCall = fetchSpy.mock?.lastCall?.[0];
      expect(secondCall.url).toEqual('https://fake.okta.com/token');
      expect(secondCall.method).toEqual('POST');
      expect(secondCall.headers).toEqual(new Headers({
        'accept': 'application/json',
        'X-Okta-User-Agent-Extended': 'fake-useragent',
        'content-type': 'application/x-www-form-urlencoded;charset=UTF-8'
      }));
      // request.text returns raw request body
      expect(await secondCall.text()).toEqual(new URLSearchParams({
        client_id: 'fake',
        grant_type: 'refresh_token',
        scope: 'openid email profile',
        refresh_token: 'testRefreshToken2'
      }).toString());
    });
  });

  describe('getters/setters', () => {
    describe('get expiresAt', () => {
      it('returns Date object representing the datetime the token will expired', () => {
        const { raw } = context;
        const token = new Token(raw);
        const expiresAt = token.expiresAt;
        const issuedAt = token.issuedAt.valueOf();
        expect(expiresAt).toEqual(new Date(issuedAt + 300 * 1000)); // raw.expiresIn = 300
      });

      // TODO: rewrite this test when TimeCoordinator class is written
      // it('return expiresAt Date using custom nowProvider', () => {
      //   const { raw } = context;
      //   const fakeStamp = 1000;
      //   const nowProvider = jest.fn(() => fakeStamp);
      //   mocked.getConfig.mockReturnValueOnce({ nowProvider });
      //   const token = new Token(raw);
      //   const expiresAt = token.expiresAt;
      //   expect(expiresAt).toEqual(new Date(fakeStamp + 300 * 1000)); // raw.expiresIn = 300
      //   expect(nowProvider).toHaveBeenCalledTimes(1);
      // });

      it('should throw, no setter', () => {
        const { raw } = context;
        const token = new Token(raw);
        // @ts-expect-error
        expect(() => token.expiresAt = new Date())
          .toThrow('Cannot set property expiresAt of #<Token> which has only a getter');
      });
    });

    it('get isExpired', () => {
      const { raw } = context;
      const t1 = new Token(raw);
      expect(t1.isExpired).toBe(false);

      raw.issuedAt = 1000;
      const t2 = new Token(raw);
      expect(t2.isExpired).toBe(true);
    });

    it('get isExpired applies `clockTolerance` leniently', () => {
      const { raw } = context;
      raw.expiresIn = 300;
      Platform.TimeCoordinator.clockTolerance = 60;
      try {
        raw.issuedAt = Date.now() - (270 * 1000);   // expires in 30 seconds
        expect(new Token(raw).isExpired).toBe(false);

        raw.issuedAt = Date.now() - (330 * 1000);   // expired 30 seconds ago
        expect(new Token(raw).isExpired).toBe(false);

        raw.issuedAt = Date.now() - (390 * 1000);   // expired 90 seconds ago
        expect(new Token(raw).isExpired).toBe(true);
      }
      finally {
        Platform.TimeCoordinator.clockTolerance = 0;   // restore clockTolerance
      }
    });

    describe('get scopes', () => {
      it('should return scopes are array of strings', () => {
        const { raw } = context;
        const t1 = new Token(raw);
        expect(t1.scope).toEqual('openid email profile offline_access');
        expect(t1.scopes).toEqual(['openid', 'email', 'profile', 'offline_access']);
      });
    });
  });

  describe('methods', () => {
    it('.toJSON', () => {
      const { raw } = context;
      const token = new Token(raw);
      const value = token.toJSON();
      expect(value).toMatchObject(raw);

      const { idToken, refreshToken, ...minimal } = raw;
      const t2 = new Token(minimal);
      expect(t2.toJSON()).toMatchObject(minimal);
    });

    it('.merge', () => {
      const { raw } = context;
      const { issuedAt, refreshToken, ...minimal } = raw;
      const token = new Token(raw);
      const newToken = new Token(minimal);
      expect(token.refreshToken).toEqual(refreshToken);
      expect(newToken.refreshToken).toEqual(undefined);
      const merged = newToken.merge(token);
      expect(merged.refreshToken).toEqual(refreshToken);
    });

    describe('.authorize', () => {
      it('will authorize a request using bearer tokens', async () => {
        // Bearer token strategy
        const t1 = new Token(mockTokenResponse());
  
        // called with fetch signature (url, RequestInit)
        const bc1 = await t1.authorize('http://localhost:8080/foo', { headers: { foo: 'bar' }});
        expect(bc1).toBeInstanceOf(Request);
        expect(Object.fromEntries(bc1.headers.entries())).toEqual({
          foo: 'bar',
          authorization: `Bearer ${t1.accessToken}`
        });
  
        // called with Request
        const req1 = new Request('http://localhost:8080/foo', { headers: { foo: 'bar' }});
        const bc2 = await t1.authorize(req1);
        expect(req1).toBeInstanceOf(Request);
        expect(bc2).toBe(req1);
        expect(Object.fromEntries(bc2.headers.entries())).toEqual({
          foo: 'bar',
          authorization: `Bearer ${t1.accessToken}`
        });
      });

      it('will authorize a request using dpop-bound tokens', async () => {
        // DPoP token strategy
        const token = new Token(mockTokenResponse(null, {
          tokenType: 'DPoP',
          context: { dpopPairId: 'dpopPairId' }
        }));
        jest.spyOn(Platform.DPoPSigningAuthority, 'sign').mockImplementation((request) => {
          request.headers.set('dpop', 'dpopproof');
          return Promise.resolve(request);
        });

        // called with fetch signature (url, RequestInit)
        const bc1 = await token.authorize('http://localhost:8080/foo', { headers: { foo: 'bar' }});
        expect(bc1).toBeInstanceOf(Request);
        expect(Object.fromEntries(bc1.headers.entries())).toEqual({
          foo: 'bar',
          authorization: `DPoP ${token.accessToken}`,
          dpop: 'dpopproof'
        });
        expect(Platform.DPoPSigningAuthority.sign).toHaveBeenCalledTimes(1);
        expect(Platform.DPoPSigningAuthority.sign).toHaveBeenLastCalledWith(
          expect.any(Request),
          expect.objectContaining({ keyPairId: 'dpopPairId', accessToken: token.accessToken })
        );

        // called with Request
        const req1 = new Request('http://localhost:8080/foo', { headers: { foo: 'bar' }});
        const bc2 = await token.authorize(req1);
        expect(req1).toBeInstanceOf(Request);
        expect(bc2).toBe(req1);
        expect(Object.fromEntries(bc2.headers.entries())).toEqual({
          foo: 'bar',
          authorization: `DPoP ${token.accessToken}`,
          dpop: 'dpopproof'
        });
        expect(Platform.DPoPSigningAuthority.sign).toHaveBeenCalledTimes(2);
        expect(Platform.DPoPSigningAuthority.sign).toHaveBeenLastCalledWith(
          expect.any(Request),
          expect.objectContaining({ keyPairId: 'dpopPairId', accessToken: token.accessToken })
        );

        // called with fetch signature (url, RequestInit) and dpop nonce
        const bc3 = await token.authorize('http://localhost:8080/foo', { headers: { foo: 'bar' }, dpopNonce: 'nonceuponatime' });
        expect(bc3).toBeInstanceOf(Request);
        expect(Object.fromEntries(bc1.headers.entries())).toEqual({
          foo: 'bar',
          authorization: `DPoP ${token.accessToken}`,
          dpop: 'dpopproof'
        });
        expect(Platform.DPoPSigningAuthority.sign).toHaveBeenCalledTimes(3);
        expect(Platform.DPoPSigningAuthority.sign).toHaveBeenLastCalledWith(
          expect.any(Request),
          expect.objectContaining({
            keyPairId: 'dpopPairId',
            accessToken: token.accessToken,
            nonce: 'nonceuponatime'
          })
        );
      });
    });

    it('.willBeExpiredIn / .willBeValidIn', () => {
      const { raw } = context;
      const t1 = new Token(raw);
      expect(t1.isExpired).toBe(false);
      expect(t1.willBeExpiredIn(30)).toBe(false);
      expect(t1.willBeValidIn(30)).toBe(true);

      raw.issuedAt = 1000;
      const t2 = new Token(raw);
      expect(t2.isExpired).toBe(true);
      expect(t2.willBeExpiredIn(30)).toBe(true);
      expect(t2.willBeValidIn(30)).toBe(false);

      raw.issuedAt = Date.now();
      raw.expiresIn = 25;   // expires in 25 seconds
      const t3 = new Token(raw);
      expect(t3.isExpired).toBe(false);
      expect(t3.willBeExpiredIn(30)).toBe(true);
      expect(t3.willBeValidIn(30)).toBe(false);

      raw.issuedAt = Date.now();
      raw.expiresIn = 35;   // expires in 25 seconds
      const t4 = new Token(raw);
      expect(t4.isExpired).toBe(false);
      expect(t4.willBeExpiredIn(30)).toBe(false);
      expect(t4.willBeValidIn(30)).toBe(true);
    });
  });

  describe('namespace methods', () => {
    it('extractContext', () => {
      const required = {
        issuer: 'http://localhost:8080',
        clientId: 'fake',
        scopes: ['foo', 'bar'],
      };

      const tokenContext = {
        ...required,
        acrValues: 'some:acr:value',
        dpopPairId: 'somekeypairid'
      };

      expect(Token.extractContext(tokenContext)).toEqual(tokenContext);
      expect(Token.extractContext({ ...tokenContext, foo: 1, bar: 1 })).toEqual(tokenContext);
      expect(Token.extractContext({ ...tokenContext, acrValues: undefined, dpopPairId: undefined })).toEqual(required);
    });
  });
});
