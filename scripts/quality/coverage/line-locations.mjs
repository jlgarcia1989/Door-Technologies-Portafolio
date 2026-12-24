// How the messages of the coverage gates name the lines of a file (design D4 of ci-pipeline).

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
