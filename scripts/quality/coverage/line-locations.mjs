// How the coverage gates number the lines of a file, and name them in their messages (design D4 of ci-pipeline).

/**
 * @param {string} text with line feeds only
 * @param {number} position of one of its characters
 * @returns {number} the line of that character, counted from 1
 */
export function lineAt(text, position) {
  return text.slice(0, position).split('\n').length;
}

/**
 * @param {string} file
 * @param {Iterable<number>} lines the numbers of some of its lines
 * @returns {string[]} their locations in order, such as `server.js:3-5` for lines that follow each other
 */
export function locationsOf(file, lines) {
  const numbers = [...new Set(lines)].sort((one, other) => one - other);
  const starts = numbers.filter((number, index) => numbers[index - 1] !== number - 1);
  const ends = numbers.filter((number, index) => numbers[index + 1] !== number + 1);
  return starts.map((start, index) => `${file}:${start}${ends[index] === start ? '' : `-${ends[index]}`}`);
}
