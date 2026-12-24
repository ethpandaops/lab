import { existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';

const SRC = new URL('../../src/', import.meta.url);

/** The file an import without an extension means, as the bundler reads it */
function fileOf(url: URL): string | null {
  const found = ['.ts', '/index.ts', ''].find(end => existsSync(fileURLToPath(url.href + end)));
  return found === undefined ? null : url.href + found;
}

registerHooks({
  resolve(specifier, context, next) {
    const url = specifier.startsWith('@/')
      ? new URL(specifier.slice(2), SRC)
      : specifier.startsWith('.') && context.parentURL?.startsWith(SRC.href)
        ? new URL(specifier, context.parentURL)
        : null;
    const file = url && fileOf(url);
    return file ? { url: file, shortCircuit: true, format: 'module-typescript' } : next(specifier, context);
  },
});
