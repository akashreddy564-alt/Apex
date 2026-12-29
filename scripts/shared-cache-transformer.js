// Lets every worktree of this repo reuse the same prepared copies of packages.
//
// Jest keys its cache by the project's folder, so each new worktree used to
// prepare all of node_modules again, for minutes. Here a package file's key is
// what really decides the result: its text, the installed versions
// (package-lock.json) and our Babel setup. Our own files keep Jest's usual key,
// since their error messages name a path that must be this worktree's.
const { createHash } = require('crypto');
const fs = require('fs');
const path = require('path');
const { createTransformer } = require('babel-jest').default;
const { resolveBabelOptions } = require('jest-expo/src/resolveBabelOptions');

// Animation packages keep the folder that first prepared them in debug-only source
// maps. Nothing reads those in a test.

/** Babel writes the project's own folder or settings into files that ask for these. */
const PROJECT_SETTINGS = /process\.env(?!\.NODE_ENV\b)|__dirname|__filename/;

const read = (file) => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '');

module.exports = {
  createTransformer() {
    const base = createTransformer(resolveBabelOptions(process.cwd()));
    let setup;
    const setupOf = ({ rootDir }) =>
      (setup ??= ['package-lock.json', 'babel.config.js', 'tailwind.config.js', 'scripts/shared-cache-transformer.js']
        .map((file) => read(path.join(rootDir, file)))
        .join('\0'));

    const packageKey = (source, file, transform) => {
      const { config, configString, instrument } = transform;
      const inside = path.relative(config.rootDir, file);
      if (instrument || !inside.startsWith(`node_modules${path.sep}`) || PROJECT_SETTINGS.test(source)) return null;
      return createHash('sha1')
        .update(
          [
            setupOf(config),
            configString.split(config.rootDir).join('<project>'),
            inside,
            source,
            process.version,
            process.env.NODE_ENV ?? '',
            process.env.BABEL_ENV ?? '',
          ].join('\0'),
        )
        .digest('hex')
        .slice(0, 32);
    };

    return {
      ...base,
      getCacheKey: (...args) => packageKey(...args) ?? base.getCacheKey(...args),
      getCacheKeyAsync: async (...args) => packageKey(...args) ?? base.getCacheKeyAsync(...args),
    };
  },
};
