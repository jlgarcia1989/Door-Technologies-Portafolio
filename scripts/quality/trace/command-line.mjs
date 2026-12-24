// The command line that the gates share (design D4 and D5 of ci-pipeline): at most one argument, the
// absolute path of the repository to read, the options of the command, and the exit code 2 for what the
// command cannot use.

import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { InputError } from './input-error.mjs';
import { openRepository } from './trace-repository.mjs';

/** @typedef {import('./trace-repository.mjs').Repository} Repository */
/** @typedef {Record<string, string | undefined>} OptionValues */

/**
 * @param {string[]} args
 * @param {string[]} names of the options
 * @returns {{ positionals: string[], values: OptionValues }}
 * @throws {InputError} for an option that is not one of them, or that has no value
 */
function readArguments(args, names) {
  const options = Object.fromEntries(names.map((name) => [name, { type: /** @type {const} */ ('string') }]));
  try {
    const { positionals, values } = parseArgs({ args, options, allowPositionals: true });
    const withoutValue = names.find((name) => values[name] === '');
    if (withoutValue !== undefined) {
      throw new InputError(`--${withoutValue} needs a value`);
    }
    return { positionals, values };
  } catch (error) {
    const { code, message } = /** @type {NodeJS.ErrnoException} */ (error);
    throw code?.startsWith('ERR_PARSE_ARGS_') ? new InputError(message) : error;
  }
}

/**
 * @param {object} command
 * @param {string} command.name what its error messages start with
 * @param {string[]} command.args without a path, it reads the repository that holds this file
 * @param {string[]} [command.options] the names of its options, each of which takes a value
 * @param {(repository: Repository, repoRoot: string, values: OptionValues) => number} command.run its body,
 *   which gives the exit code
 * @returns {number} the exit code: the one of the body, or 2 when it cannot use what it was given
 */
export function runCommand({ name, args, options = [], run }) {
  try {
    const { positionals, values } = readArguments(args, options);
    if (positionals.length > 1) {
      throw new InputError('give at most one argument, the absolute path of the repository root');
    }
    const repoRoot = positionals[0] ?? fileURLToPath(new URL('../../..', import.meta.url));
    return run(openRepository(repoRoot), repoRoot, values);
  } catch (error) {
    if (!(error instanceof InputError)) {
      throw error;
    }
    console.error(`${name}: ${error.message}`);
    return 2;
  }
}
