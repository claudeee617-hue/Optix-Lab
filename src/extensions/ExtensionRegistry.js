// OPTIX LAB — reviewed, same-origin lab extension contract.
// Extensions are imported as application modules at build time; remote scripts and
// user-supplied URLs are deliberately unsupported.
import { DEFAULT_STATE } from '../core/StateManager.js';

const ID_PATTERN = /^[a-z][a-z0-9-]{1,47}$/;
const STATE_KEYS = new Set(Object.keys(DEFAULT_STATE));

function validateDefinition(definition) {
  if (!definition || typeof definition !== 'object') throw new TypeError('Extension definition must be an object.');
  if (typeof definition.id !== 'string' || !ID_PATTERN.test(definition.id)) throw new TypeError('Extension ID must be 2–48 lowercase letters, digits or hyphens and start with a letter.');
  if (typeof definition.title !== 'string' || !definition.title.trim() || definition.title.length > 80) throw new TypeError('Extension title must be a non-empty string of at most 80 characters.');
  if (typeof definition.description !== 'string' || definition.description.length > 500) throw new TypeError('Extension description must be a string of at most 500 characters.');
  if (!Array.isArray(definition.stateKeys) || definition.stateKeys.some(key => typeof key !== 'string' || !STATE_KEYS.has(key))) {
    throw new TypeError('Extension stateKeys must contain only known OPTIX LAB state keys.');
  }
  if (new Set(definition.stateKeys).size !== definition.stateKeys.length) throw new TypeError('Extension stateKeys must not contain duplicates.');
  if (typeof definition.mount !== 'function') throw new TypeError('Extension must provide a mount(container, context) function.');
  if (definition.update !== undefined && typeof definition.update !== 'function') throw new TypeError('Extension update must be a function when provided.');
  if (definition.destroy !== undefined && typeof definition.destroy !== 'function') throw new TypeError('Extension destroy must be a function when provided.');
  return Object.freeze({
    id: definition.id,
    title: definition.title.trim(),
    description: definition.description.trim(),
    stateKeys: Object.freeze([...definition.stateKeys]),
    mount: definition.mount,
    update: definition.update,
    destroy: definition.destroy,
  });
}

/** Register only reviewed local modules; this registry never imports a URL or executes model output. */
export class ExtensionRegistry {
  #definitions = new Map();
  #mounted = new Map();

  register(definition) {
    const validated = validateDefinition(definition);
    if (this.#definitions.has(validated.id)) throw new RangeError(`Extension already registered: ${validated.id}`);
    this.#definitions.set(validated.id, validated);
    return validated;
  }

  list() {
    return [...this.#definitions.values()].map(({ id, title, description, stateKeys }) => ({ id, title, description, stateKeys: [...stateKeys] }));
  }

  mount(id, container, context = {}) {
    const definition = this.#definitions.get(id);
    if (!definition) throw new RangeError(`Unknown extension: ${id}`);
    if (!container || typeof container !== 'object') throw new TypeError('A mount container is required.');
    if (this.#mounted.has(id)) throw new RangeError(`Extension is already mounted: ${id}`);
    const safeContext = Object.freeze({
      getState: typeof context.getState === 'function'
        ? () => {
            const current = context.getState() || {};
            return Object.freeze(Object.fromEntries(definition.stateKeys.map(key => [key, current[key]])));
          }
        : () => Object.freeze({}),
      emit: typeof context.emit === 'function' ? context.emit : () => {},
    });
    const instance = definition.mount(container, safeContext);
    if (instance && typeof instance.then === 'function') throw new TypeError('Extension mount must be synchronous; load local module dependencies before registration.');
    this.#mounted.set(id, { definition, container, instance });
    return instance;
  }

  update(id, context = {}) {
    const mounted = this.#mounted.get(id);
    if (!mounted) return false;
    if (!mounted.definition.update) return false;
    const current = context.state || {};
    const state = Object.freeze(Object.fromEntries(mounted.definition.stateKeys.map(key => [key, current[key]])));
    mounted.definition.update(mounted.instance, state);
    return true;
  }

  unmount(id) {
    const mounted = this.#mounted.get(id);
    if (!mounted) return false;
    try {
      if (mounted.definition.destroy) mounted.definition.destroy(mounted.instance, mounted.container);
      else mounted.instance?.destroy?.();
    } finally {
      this.#mounted.delete(id);
    }
    return true;
  }

  unmountAll() {
    const failures = [];
    for (const id of [...this.#mounted.keys()]) {
      try { this.unmount(id); } catch (error) { failures.push({ id, error }); }
    }
    return failures;
  }
}

export function createExtensionRegistry() { return new ExtensionRegistry(); }
