// Whether a file is more than data (design D4 of ci-pipeline). An exclusion registry may leave out a file as
// data only when it holds no logic (the standard's registry rules, section 5).

const COMMENT = /\/\/.*|\/\*[\s\S]*?\*\//;
const TEXT = /'(?:[^'\\\n]|\\[\s\S])*'|"(?:[^"\\\n]|\\[\s\S])*"/;
/** The sign that joins a text to the next one. */
const JOIN = /\s*\+\s*(?=['"])/;
/** The sign of a number where a value starts, or the one of its exponent. */
const SIGN = /(?<=[=:,[(]\s*|\d[eE])[+-](?=[\d.])/;
/** What says nothing about the logic of a file. The call only freezes data. */
const HARMLESS = new RegExp(
  `${COMMENT.source}|(?:${TEXT.source})(?:${JOIN.source})?|${SIGN.source}|\\bObject\\.freeze\\(`, 'g');
// Names, numbers, and the signs of lists, objects and assignments are data. The rest needs another sign or one
// of these words, but for two: an equality, and an assignment to several names or to an element.
const LOGIC = /[^\p{ID_Continue}$\s{}[\]).,:;=]|==|[}\]]\s*=|\b(?:await|class|delete|in|instanceof|new|return|throw|try|typeof|void)\b/u;

/**
 * Reads the text without a parser, so in doubt it answers yes: for a key without quotes that is one of the
 * words above, for example.
 * @param {string} text a JavaScript file, with line feeds only
 * @returns {boolean} whether it holds anything but literals, texts joined to each other, names, the lists and
 *   objects that hold them, `Object.freeze`, imports and exports
 */
export function holdsLogic(text) {
  return LOGIC.test(text.replace(HARMLESS, ' '));
}
