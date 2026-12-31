// The command of the registry check (design D7 of ci-pipeline): it compares each entry of the lockfile with what
// npm's registry publishes under its name and version. npm trusts what an entry says that a package needs, so an
// altered one can bring a package that nobody published it with. It needs the network, and no installed package.
//
// Usage: node registry-check.mjs [absolute path of the repository root]
// Without a path it checks its own repository. It exits with 0 when the check passes, 1 when it fails, also for want
// of an answer, and 2 when it cannot use the root.

import { setTimeout as sleep } from 'node:timers/promises';
import { printResult, runCommand } from '../trace/command-line.mjs';
import { openGraph } from './dependency-graph.mjs';
import { entryFailures } from './entry-rules.mjs';
import { LOCKFILE, readLockfile } from './lockfile.mjs';
import { registryDifferences } from './registry-comparison.mjs';
import { createRegistryReader } from './registry-reader.mjs';

/** @typedef {import('./lockfile.mjs').Entry} Entry */

const NAME = 'registry check';

/** @type {Entry[]} */
let packages = [];

// The rules that need no base come first: with them, each entry has one address to ask for.
const exitCode = runCommand({
  name: NAME,
  args: process.argv.slice(2),
  run: (repository) => {
    const { entries, problems } = readLockfile(repository.read(LOCKFILE));
    if (problems.length > 0) {
      return printResult(NAME, { notes: [], failures: problems });
    }
    const graph = openGraph(entries);
    const failures = entryFailures(graph);
    packages = graph.packages;
    return failures.length === 0 ? 0 : printResult(NAME, { notes: [], failures });
  },
});

/**
 * @returns {Promise<number>} the exit code of the comparison with the registry
 */
async function compareWithRegistry() {
  const versions = new Map(packages.map(({ id, name, content }) => [id, { name, version: content.version }]));
  const readVersions = createRegistryReader({ fetch, wait: (ms, signal) => sleep(ms, undefined, { signal }) });
  const { answers, failures } = await readVersions([...versions.values()]);
  return printResult(NAME, {
    notes: [`entries: ${packages.length}, versions that the registry answered: ${answers.size} of ${versions.size}`],
    failures: [...registryDifferences(packages, answers), ...failures],
  }, ", compared with npm's registry");
}

process.exitCode = exitCode === 0 ? await compareWithRegistry() : exitCode;
