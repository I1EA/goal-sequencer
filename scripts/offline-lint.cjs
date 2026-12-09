// Runs the Forge CLI's manifest validation and client-side linters without logging in.
// `forge lint` itself needs `forge login`. This is a stand-in for machines with no credentials.
// Usage: node scripts/offline-lint.cjs   (needs @forge/cli installed globally)
const path = require('path');
const fs = require('fs');
const { execSync } = require('child_process');

const globalRoot = execSync('npm root -g').toString().trim();
const forgeModules = path.join(globalRoot, '@forge/cli/node_modules/@forge');
const { validate } = require(path.join(forgeModules, 'manifest'));
const lintPkg = require(path.join(forgeModules, 'lint'));

function listJs(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? listJs(p) : p.endsWith('.js') ? [p] : [];
  });
}

(async () => {
  const result = await validate(false);
  if (!result.success) {
    console.error('Manifest errors:');
    for (const e of result.errors) console.error(` - line ${e.line}: ${e.message}`);
    process.exit(1);
  }
  console.log('manifest.yml: valid');

  const logger = { info: console.log, warn: console.warn, error: console.error, debug() {}, emptyLine() {}, };
  // Feature flags normally come from Atlassian's servers. Offline we answer "no flags, no deprecated runtimes".
  const statsig = new Proxy({}, { get: (_t, name) => async () => (name === 'getDeprecatedRuntimes' ? [] : false) });
  const files = listJs('src');
  const results = await lintPkg.lint(files, result.manifestObject.typedContent, 'default', logger, statsig, {
    linter: { mode: 'client-side' },
  });
  lintPkg.reportLintResults(logger, results, true);
  const { errors } = lintPkg.problemCount(results);
  process.exit(errors > 0 ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
