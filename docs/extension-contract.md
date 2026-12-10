# Reviewed local lab extension contract

OPTIX LAB's current `src/extensions/ExtensionRegistry.js` is a small lifecycle registry for **reviewed local ES modules imported by the application at build time**. It is not a remote plugin loader, marketplace or sandbox.

## Definition

```js
const extension = {
  id: 'custom-dof-lab',
  title: 'Custom DoF Lab',
  description: 'A reviewed same-origin lab module.',
  stateKeys: ['focalLength', 'fNumber', 'focusDistance'],
  mount(container, context) { /* create UI/view synchronously */ return instance; },
  update(instance, allowedStateProjection) { /* update view */ },
  destroy(instance, container) { /* dispose listeners and resources */ },
};
```

`id` must be stable and lowercase. `stateKeys` are checked against `DEFAULT_STATE`; reads are projected to only the declared keys and frozen. `mount` must be synchronous; load module dependencies before registering. `destroy` is called on unmount. An update callback receives a frozen, allow-listed state projection, not the mutable state store.

## Security boundary

- Register modules from reviewed, same-origin source code only.
- Do not accept user-supplied JavaScript, URLs, remote dynamic imports, `eval`, `Function` or script tags.
- Treat any imported file, user string or model output as untrusted data.
- The registry provides lifecycle coordination, not process isolation. A trusted extension module has the same browser privileges as the app.
- Extensions must not access or persist provider API keys, chat history, credentials or unrelated private data.

## Current limitations

The registry and lifecycle tests are implemented, but no public extension marketplace, permission sandbox, iframe isolation, package publishing flow or production extension catalogue exists. Extensions are not yet wired into navigation as third-party contributions; the current built-in labs remain app-owned.
