const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');
const { withNativeWind } = require('nativewind/metro');

const config = getDefaultConfig(__dirname);

// The marketing site in site/ is a separate Next.js app with its own
// node_modules; keep Metro from crawling it.
const under = (dir) =>
  new RegExp(`^${path.join(__dirname, dir).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[/\\\\]`);

// Also skip agent worktrees (.claude/worktrees holds whole copies of this
// repo) and native build output: crawling them runs Metro out of memory.
config.resolver.blockList = [
  ...[].concat(config.resolver.blockList ?? []),
  under('site'),
  under('.claude'),
  under(path.join('ios', 'build')),
  under(path.join('ios', 'Pods')),
];

module.exports = withNativeWind(config, { input: './global.css' });
