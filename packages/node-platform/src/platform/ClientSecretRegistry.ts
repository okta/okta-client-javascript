/**
 * @module
 * @mergeModuleWith Platform
 */

import type { ClientSecretRegistry, ClientSecretRegistryContext } from '@okta/auth-foundation/core';


/**
 * An in-memory {@link AuthFoundation!ClientSecretRegistry | ClientSecretRegistry}, keyed by `client_id`
 *
 * @remarks
 * Secrets only live for the lifetime of the process and are never persisted. Register them at application startup,
 * before any request requiring client authentication is sent (token, revocation and introspection requests).
 * Calling {@link InMemoryClientSecretRegistry.set | set} again replaces a client's secret (e.g. secret rotation),
 * which applies to the next request of every client using that `client_id`
 *
 * NOTE: error messages never include secret values
 *
 * @example
 * ```ts
 * import { ClientSecrets } from '@okta/node-platform';
 *
 * ClientSecrets.set('{clientId}', process.env.CLIENT_SECRET);
 * ```
 */
export class InMemoryClientSecretRegistry implements ClientSecretRegistry {
  #secrets: Map<string, string> = new Map();
  #defaultSecret: string | undefined;

  /**
   * @param secrets - initial secrets, keyed by `client_id`
   * @param options.defaultSecret - opt-in secret returned for any `client_id` without a registered secret
   */
  constructor (secrets: Record<string, string> = {}, options: { defaultSecret?: string } = {}) {
    for (const [clientId, secret] of Object.entries(secrets)) {
      this.set(clientId, secret);
    }

    if (options.defaultSecret !== undefined) {
      this.defaultSecret = options.defaultSecret;
    }
  }

  /**
   * Opt-in secret returned for any `client_id` without a registered secret. Set to `undefined` to remove it
   *
   * @remarks
   * Only applies to clients configured with a confidential client authentication method; public clients
   * (`authentication: 'none'`) never resolve a secret
   */
  get defaultSecret (): string | undefined {
    return this.#defaultSecret;
  }

  set defaultSecret (secret: string | undefined) {
    if (secret !== undefined) {
      InMemoryClientSecretRegistry.validateSecret(secret);
    }
    this.#defaultSecret = secret;
  }

  /**
   * Returns the secret registered for `client.clientId`, otherwise the {@link InMemoryClientSecretRegistry.defaultSecret | defaultSecret}
   */
  get (client: ClientSecretRegistryContext): string | undefined {
    return this.#secrets.get(client.clientId) ?? this.#defaultSecret;
  }

  /**
   * Registers (or replaces) the secret of a client
   */
  set (clientId: string, secret: string): void {
    if (typeof clientId !== 'string' || !clientId) {
      throw new TypeError('Invalid clientId');
    }
    InMemoryClientSecretRegistry.validateSecret(secret);
    this.#secrets.set(clientId, secret);
  }

  /**
   * Removes the secret of a client. Returns `true` if a secret was registered
   */
  delete (clientId: string): boolean {
    return this.#secrets.delete(clientId);
  }

  /**
   * Removes all registered secrets, including the {@link InMemoryClientSecretRegistry.defaultSecret | defaultSecret}
   */
  clear (): void {
    this.#secrets.clear();
    this.#defaultSecret = undefined;
  }

  /** NOTE: never include the secret value in the error */
  private static validateSecret (secret: unknown): void {
    if (typeof secret !== 'string' || !secret) {
      throw new TypeError('Invalid client secret');
    }
  }
}
