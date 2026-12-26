// The error that means "this command cannot use what it was given" (design D4 and D5 of ci-pipeline). It
// has a module of its own, so the modules that throw it need not import the command line, which imports
// some of them.

/** An input that a command cannot use, such as its root or its base. The command exits with 2. */
export class InputError extends Error {}
