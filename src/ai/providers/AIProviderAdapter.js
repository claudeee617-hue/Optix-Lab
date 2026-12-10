/**
 * Shared provider adapter contract. Implementations may wrap direct browser BYOK
 * or a user-run local proxy, but must never persist credentials or log prompts.
 */
export class AIProviderAdapter {
  constructor({ id, label, capabilities = {} } = {}) {
    if (typeof id !== 'string' || !/^[a-z][a-z0-9-]{1,31}$/.test(id)) throw new TypeError('A stable provider ID is required.');
    if (typeof label !== 'string' || !label.trim() || label.length > 80) throw new TypeError('A provider label is required.');
    this.id = id;
    this.label = label;
    this.capabilities = Object.freeze({ modelList: true, chat: true, streaming: false, local: false, ...capabilities });
  }

  async listModels() { throw new Error(`${this.label} must implement listModels().`); }
  async testConnection() { throw new Error(`${this.label} must implement testConnection().`); }
  async chat() { throw new Error(`${this.label} must implement chat().`); }
}
