// Turns `import { Bell, X as Close } from 'lucide-react-native'` into one import
// per icon. Metro doesn't tree-shake, so the plain import ships and loads every
// icon in the package (about 1,800 modules) for the few dozen the app draws.
//
// Metro's cache doesn't watch this file or lucide's version: after changing
// either, start or export once with --clear.
const fs = require('fs');
const path = require('path');

const PACKAGE = 'lucide-react-native';

// The package's exports that are only types.
const TYPES = new Set(['IconNode', 'LucideIcon', 'LucideIconData', 'LucideIconNode', 'LucideProps']);

let icons;

/** Every exported icon name, aliases included, to its file: CheckCircle2 -> circle-check. */
function iconFiles() {
  if (icons) return icons;
  // Resolves to dist/cjs/lucide-react-native.js; the ES barrel next door is easy to read.
  const barrel = path.join(path.dirname(require.resolve(PACKAGE)), '..', 'esm', `${PACKAGE}.mjs`);
  const map = new Map();
  for (const [, names, file] of fs
    .readFileSync(barrel, 'utf8')
    .matchAll(/export \{([^}]*)\} from '\.\/icons\/([^'/]+)\.mjs'/g)) {
    for (const [, name] of names.matchAll(/default as (\w+)/g)) map.set(name, file);
  }
  if (map.size === 0) throw new Error(`lucide-icons: found no icons in ${barrel}; its format may have changed.`);
  icons = map;
  return icons;
}

module.exports = function lucideIcons({ types: t }) {
  const nameOf = (node) => (t.isStringLiteral(node) ? node.value : node.name);

  function rewrite(declaration) {
    const { node } = declaration;
    if (node.importKind === 'type' || node.importKind === 'typeof') return;
    // `import * as Lucide` asks for everything; a bare import has no names to map.
    if (node.specifiers.length === 0 || node.specifiers.some((s) => t.isImportNamespaceSpecifier(s))) return;

    const types = [];
    const imports = [];
    for (const specifier of node.specifiers) {
      const name = t.isImportSpecifier(specifier) ? nameOf(specifier.imported) : 'default';
      if (specifier.importKind === 'type' || specifier.importKind === 'typeof' || TYPES.has(name)) {
        types.push(t.importSpecifier(specifier.local, t.identifier(name)));
        continue;
      }
      const file = iconFiles().get(name);
      if (!file) {
        throw declaration.buildCodeFrameError(
          `lucide-icons: '${name}' is not an icon in ${PACKAGE}. Check the spelling, or, if it is a type, ` +
            `import it with \`import type\`. Anything else would load every icon (see scripts/babel/lucide-icons.js).`,
        );
      }
      imports.push(
        t.inheritsComments(
          t.importDeclaration(
            [t.importDefaultSpecifier(specifier.local)],
            t.stringLiteral(`${PACKAGE}/icons/${file}`),
          ),
          specifier,
        ),
      );
    }
    // Types go in an `import type`, which is always erased: one surviving
    // import of the package itself would bring every icon back.
    if (types.length > 0) {
      const typeImport = t.importDeclaration(types, t.stringLiteral(PACKAGE));
      typeImport.importKind = 'type';
      imports.push(typeImport);
    }
    for (const made of imports) made.loc = node.loc;
    t.inheritsComments(imports[0], node);
    declaration.replaceWithMultiple(imports);
  }

  return {
    name: 'lucide-icons',
    visitor: {
      Program: {
        // On enter, before the TypeScript and module transforms touch the imports.
        enter(program) {
          let changed = false;
          for (const statement of program.get('body')) {
            if (statement.node.source?.value !== PACKAGE) continue;
            if (statement.isImportDeclaration()) {
              rewrite(statement);
              changed = true;
            } else if (statement.isExportNamedDeclaration() && statement.node.exportKind !== 'type') {
              throw statement.buildCodeFrameError(
                `lucide-icons: re-exporting from ${PACKAGE} would load every icon. Import the icon, then export it.`,
              );
            }
          }
          // The TypeScript transform drops imports it thinks are unused, so the
          // new ones need their references counted.
          if (changed) program.scope.crawl();
        },
      },
    },
  };
};
