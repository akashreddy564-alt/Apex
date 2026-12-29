// Run: node --test scripts/babel/lucide-icons.test.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { transformSync } = require('@babel/core');
const plugin = require.resolve('./lucide-icons.js');

/** The plugin alone; TypeScript syntax is parsed but left in place. */
const run = (code) =>
  transformSync(code, {
    babelrc: false,
    configFile: false,
    filename: 'x.tsx',
    plugins: [plugin],
    parserOpts: { plugins: ['typescript', 'jsx'] },
  }).code.replaceAll('"', "'");

/** The whole app config, as Metro runs it. */
function runApp(code, env = 'production') {
  const root = new URL('../..', import.meta.url).pathname;
  return transformSync(code, {
    babelrc: false,
    configFile: false,
    extends: `${root}babel.config.js`,
    cwd: root,
    root,
    filename: `${root}components/x.tsx`,
    envName: env,
    caller: { name: 'metro', bundler: 'metro', platform: 'ios', engine: 'hermes', isDev: false, projectRoot: root, routerRoot: 'app' },
  }).code;
}

test('one import per icon, keeping local names', () => {
  assert.equal(
    run("import { Bell, X as Close } from 'lucide-react-native';"),
    "import Bell from 'lucide-react-native/icons/bell';\nimport Close from 'lucide-react-native/icons/x';",
  );
});

test('aliases go to the file that holds the icon', () => {
  const out = run("import { CheckCircle2, AlertTriangle, BellIcon, LucideBell } from 'lucide-react-native';");
  assert.match(out, /import CheckCircle2 from 'lucide-react-native\/icons\/circle-check'/);
  assert.match(out, /import AlertTriangle from 'lucide-react-native\/icons\/triangle-alert'/);
  assert.match(out, /import BellIcon from 'lucide-react-native\/icons\/bell'/);
  assert.match(out, /import LucideBell from 'lucide-react-native\/icons\/bell'/);
});

test('types move to an import type, marked or not', () => {
  for (const spec of ['type LucideIcon', 'LucideIcon']) {
    assert.equal(
      run(`import { Bell, ${spec} } from 'lucide-react-native';`),
      "import Bell from 'lucide-react-native/icons/bell';\nimport type { LucideIcon } from 'lucide-react-native';",
    );
  }
});

test('type-only, namespace, require and other packages stay as they are', () => {
  for (const code of [
    "import type { LucideIcon } from 'lucide-react-native';",
    "import * as Lucide from 'lucide-react-native';",
    "const Lucide = require('lucide-react-native');",
    "jest.mock('lucide-react-native');",
    "import { Bell } from './icons';",
  ]) {
    assert.equal(run(code), code);
  }
});

test('an unknown name, a default import or a re-export fails the build', () => {
  assert.throws(() => run("import { Bel } from 'lucide-react-native';"), /'Bel' is not an icon in lucide-react-native/);
  assert.throws(() => run("import { createLucideIcon } from 'lucide-react-native';"), /'createLucideIcon' is not an icon/);
  assert.throws(() => run("import Lucide from 'lucide-react-native';"), /'default' is not an icon/);
  assert.throws(() => run("export { Bell } from 'lucide-react-native';"), /re-exporting/);
});

test('the app config keeps used icons and never loads the whole package', () => {
  const out = runApp(
    "import { Bell, X as Close, type LucideIcon } from 'lucide-react-native';\n" +
      'const all: LucideIcon[] = [Bell];\nexport const A = () => <Close size={all.length} />;',
  );
  assert.match(out, /lucide-react-native\/icons\/bell/);
  assert.match(out, /lucide-react-native\/icons\/x/);
  assert.doesNotMatch(out, /['"]lucide-react-native['"]/);
});

test('jest keeps the plain import, so mocks of the package work', () => {
  const out = runApp("import { Bell } from 'lucide-react-native';\nexport const A = () => <Bell />;", 'test');
  assert.match(out, /['"]lucide-react-native['"]/);
  assert.doesNotMatch(out, /lucide-react-native\/icons/);
});
