// Reads the main specs and the deltas of the OpenSpec changes, and applies a delta as OpenSpec 2.0.0
// archives it. The reading rules are those of its core/parsers (requirement-blocks.js,
// requirement-text.js and code-fence.js), and the merge rules those of its core/specs-apply.js.
//
// `openspec validate --strict` fails on the form of a delta, such as one name in two sections. What
// archive would refuse to merge, it reports only as information. So applyDelta refuses those merges
// itself: a trace built on a delta that cannot land would be false.

const FENCE_OPENING = /^\s*(`{3,}|~{3,})(.*)/;
const FENCE_CLOSING = /^\s*(`{3,}|~{3,})\s*$/;
const HEADING = /^#{1,6}\s/;
const HEADING_ABOVE_SCENARIO = /^#{1,3}\s/;
const SECTION = /^##\s+(.+)$/;
const REQUIREMENT = /^###\s*Requirement:(.+)$/i;
const SCENARIO = /^####\s+(.*)$/;
const SCENARIO_LABEL = /^Scenario:\s*/i;
const CLOSING_SEQUENCE = /[ \t]+#+[ \t]*$/;
const METADATA = /^\*\*[^*]+\*\*:/;
const REMOVED_BULLET = /^[-*+]\s*`?###\s*Requirement:(.+?)`?$/;
const RENAME = /^(?:[-*+]\s*)?(FROM|TO):\s*`?###\s*Requirement:(.+?)`?$/;

/**
 * @typedef {{ content: string, fenced: boolean }} Line one line, and whether it is part of a fenced
 *   code block, whose headings are only examples
 */

/**
 * @typedef {{ title: string, empty: boolean }} Scenario a scenario heading, and whether nothing is
 *   written under it: OpenSpec does not count such a scenario
 */

/**
 * @typedef {object} Requirement
 * @property {string} name
 * @property {string} source the file that states it
 * @property {string} text its text as OpenSpec measures it: without scenarios, code blocks and
 *   metadata lines
 * @property {Scenario[]} scenarios
 * @property {string} raw the whole block, which tells a requirement that is already in the spec from
 *   another one with its name
 */

/**
 * @typedef {object} Delta
 * @property {string} source the file that holds it
 * @property {{ from: string, to: string }[]} renamed
 * @property {string[]} removed
 * @property {Requirement[]} modified
 * @property {Requirement[]} added
 */

/** A delta that OpenSpec refuses to read or to merge. */
export class DeltaError extends Error {}

/**
 * @param {string} text
 * @returns {Line[]}
 */
function toLines(text) {
  /** @type {string | null} the characters that opened the code block */
  let fence = null;
  return text.split('\n').map((content) => {
    if (fence === null) {
      const [, marker, info] = FENCE_OPENING.exec(content) ?? [];
      // With a backtick in the rest of the line, the line is inline code and opens nothing.
      const opens = marker !== undefined && !(marker.startsWith('`') && info.includes('`'));
      fence = opens ? marker : null;
      return { content, fenced: opens };
    }
    const closing = FENCE_CLOSING.exec(content)?.[1];
    if (closing !== undefined && closing[0] === fence[0] && closing.length >= fence.length) {
      fence = null;
    }
    return { content, fenced: true };
  });
}

/**
 * @param {Line} line
 * @param {RegExp} pattern
 * @returns {RegExpExecArray | null} the match, unless the line is part of a code block
 */
function matchOutsideCode(line, pattern) {
  return line.fenced ? null : pattern.exec(line.content);
}

/**
 * @param {string} written the text of a heading after its opening `#`s
 * @returns {string} the title, without the closing `#`s that Markdown allows
 */
function titleOf(written) {
  return written.trimStart().replace(CLOSING_SEQUENCE, '').trim();
}

/**
 * @param {Line[]} lines
 * @returns {{ title: string, lines: Line[] }[]} the `## ` sections; a title may occur more than once
 */
function sectionsOf(lines) {
  /** @type {{ title: string, lines: Line[] }[]} */
  const sections = [];
  for (const line of lines) {
    const heading = matchOutsideCode(line, SECTION);
    if (heading === null) {
      sections.at(-1)?.lines.push(line);
    } else {
      sections.push({ title: titleOf(heading[1]), lines: [] });
    }
  }
  return sections;
}

/**
 * @param {Line[]} lines the lines under a requirement's heading
 * @returns {string} its text: the prose above the next heading, or the metadata lines when there is
 *   nothing else
 */
function textOf(lines) {
  const end = lines.findIndex((line) => matchOutsideCode(line, HEADING) !== null);
  const written = lines
    .slice(0, end === -1 ? lines.length : end)
    .filter((line) => !line.fenced)
    .map((line) => line.content.trim())
    .filter((line) => line !== '');
  const prose = written.filter((line) => !METADATA.test(line));
  return (prose.length > 0 ? prose : written).join('\n');
}

/**
 * @param {Line[]} lines the lines under a requirement's heading
 * @returns {Scenario[]} every `#### ` heading, with or without the label `Scenario:`
 */
function scenariosOf(lines) {
  /** @type {Scenario[]} */
  const scenarios = [];
  /** @type {Scenario | null} */
  let current = null;
  for (const line of lines) {
    const heading = matchOutsideCode(line, SCENARIO);
    if (heading !== null) {
      current = { title: titleOf(heading[1]).replace(SCENARIO_LABEL, ''), empty: true };
      scenarios.push(current);
    } else if (matchOutsideCode(line, HEADING_ABOVE_SCENARIO) !== null) {
      current = null;
    } else if (current !== null && line.content.trim() !== '') {
      current.empty = false;
    }
  }
  return scenarios;
}

/**
 * @param {Line[]} lines the lines of a section
 * @param {string} source the file that holds the section
 * @returns {Requirement[]}
 */
function requirementsOf(lines, source) {
  /** @type {{ name: string, heading: string, lines: Line[] }[]} */
  const blocks = [];
  for (const line of lines) {
    const heading = matchOutsideCode(line, REQUIREMENT);
    if (heading === null) {
      blocks.at(-1)?.lines.push(line);
    } else {
      blocks.push({ name: titleOf(heading[1]), heading: line.content, lines: [] });
    }
  }
  return blocks.map((block) => ({
    name: block.name,
    source,
    text: textOf(block.lines),
    scenarios: scenariosOf(block.lines),
    raw: [block.heading, ...block.lines.map((line) => line.content)].join('\n').trim(),
  }));
}

/**
 * @param {Line[]} lines the lines of a REMOVED section
 * @returns {string[]} the names in its headings and in its bullets
 */
function removedNamesOf(lines) {
  return lines.flatMap((line) => {
    const match = matchOutsideCode(line, REQUIREMENT)
      ?? matchOutsideCode({ ...line, content: line.content.trim() }, REMOVED_BULLET);
    return match === null ? [] : [titleOf(match[1])];
  });
}

/**
 * @param {Line[]} lines the lines of a RENAMED section
 * @returns {{ from: string, to: string }[]}
 * @throws {DeltaError} when a FROM line is not followed by its TO line, or the reverse
 */
function renamesOf(lines) {
  /** @type {{ from: string, to: string }[]} */
  const pairs = [];
  /** @type {string | null} the FROM name that waits for its TO */
  let from = null;
  for (const line of lines) {
    const [, side, written] = matchOutsideCode({ ...line, content: line.content.trim() }, RENAME) ?? [];
    if (side === undefined) {
      continue;
    }
    if ((side === 'TO') !== (from !== null)) {
      throw new DeltaError('a RENAMED FROM or TO line has no pair');
    }
    if (from === null) {
      from = titleOf(written);
    } else {
      pairs.push({ from, to: titleOf(written) });
      from = null;
    }
  }
  if (from !== null) {
    throw new DeltaError('a RENAMED FROM or TO line has no pair');
  }
  return pairs;
}

/**
 * @param {string} text a main spec, with line feeds only
 * @param {string} source its path, for the report
 * @returns {Requirement[]} the requirements of its Requirements section
 */
export function parseSpec(text, source) {
  const section = sectionsOf(toLines(text)).find(({ title }) => title.toLowerCase() === 'requirements');
  return section === undefined ? [] : requirementsOf(section.lines, source);
}

/**
 * @param {string} text the delta of one capability, with line feeds only
 * @param {string} source its path, for the report
 * @returns {Delta}
 * @throws {DeltaError} when a rename has no pair, or the delta holds no operation
 */
export function parseDelta(text, source) {
  const sections = sectionsOf(toLines(text));
  /** @param {string} operation */
  const bodiesOf = (operation) => sections
    .filter(({ title }) => title.toLowerCase() === `${operation} requirements`)
    .map(({ lines }) => lines);
  const delta = {
    source,
    renamed: bodiesOf('renamed').flatMap(renamesOf),
    removed: bodiesOf('removed').flatMap(removedNamesOf),
    modified: bodiesOf('modified').flatMap((lines) => requirementsOf(lines, source)),
    added: bodiesOf('added').flatMap((lines) => requirementsOf(lines, source)),
  };
  if (delta.renamed.length + delta.removed.length + delta.modified.length + delta.added.length === 0) {
    throw new DeltaError('the delta holds no ADDED, MODIFIED, REMOVED or RENAMED requirement');
  }
  return delta;
}

/**
 * @param {string} name
 * @returns {string} the name without its case and its runs of spaces
 */
function fold(name) {
  return name.toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Finds the requirement that an operation names.
 * @param {Requirement[]} spec
 * @param {string} name
 * @param {string} operation the operation, for the refusal
 * @param {string} [otherName] the other name of a rename, which may change only the case
 * @returns {number} its place in the spec, or -1 when the spec does not hold it
 * @throws {DeltaError} when the spec holds the name with another case or spacing: a typing mistake
 */
function placeOf(spec, name, operation, otherName) {
  const place = spec.findIndex((requirement) => requirement.name === name);
  if (place === -1) {
    const similar = spec.find((requirement) => requirement.name !== otherName && fold(requirement.name) === fold(name));
    if (similar !== undefined) {
      throw new DeltaError(`${operation} names ${name}, which differs from ${similar.name} only in case or spacing`);
    }
  }
  return place;
}

/**
 * @param {Requirement[]} spec changed in place
 * @param {{ from: string, to: string }} rename
 * @param {string} source the file that holds the delta
 */
function applyRename(spec, { from, to }, source) {
  const place = placeOf(spec, from, 'RENAMED', to);
  const isTaken = placeOf(spec, to, 'RENAMED', from) !== -1;
  if (place === -1 && isTaken) {
    return; // The main spec already holds the new name: the delta was synced before the archive.
  }
  if (place === -1) {
    throw new DeltaError(`RENAMED names ${from}, which the spec does not hold`);
  }
  if (isTaken) {
    throw new DeltaError(`RENAMED ${from} to ${to}, which the spec already holds`);
  }
  const [, ...body] = spec[place].raw.split('\n');
  spec[place] = { ...spec[place], name: to, source, raw: [`### Requirement: ${to}`, ...body].join('\n') };
}

/**
 * @param {Requirement[]} spec changed in place
 * @param {string} name
 */
function applyRemoval(spec, name) {
  const place = placeOf(spec, name, 'REMOVED');
  if (place !== -1) {
    spec.splice(place, 1);
  }
}

/**
 * @param {Requirement[]} spec changed in place
 * @param {Requirement} requirement
 */
function applyModification(spec, requirement) {
  const place = placeOf(spec, requirement.name, 'MODIFIED');
  if (place === -1) {
    throw new DeltaError(`MODIFIED names ${requirement.name}, which the spec does not hold`);
  }
  // A title may repeat: each scenario of the spec takes one copy from the delta.
  const titles = requirement.scenarios.map(({ title }) => title);
  for (const { title } of spec[place].scenarios) {
    const copy = titles.indexOf(title);
    if (copy === -1) {
      throw new DeltaError(`MODIFIED ${requirement.name} drops the scenario ${title}`);
    }
    titles.splice(copy, 1);
  }
  spec[place] = requirement;
}

/**
 * @param {Requirement[]} spec changed in place
 * @param {Requirement} requirement
 */
function applyAddition(spec, requirement) {
  const place = placeOf(spec, requirement.name, 'ADDED');
  if (place === -1) {
    spec.push(requirement);
  } else if (spec[place].raw !== requirement.raw) {
    throw new DeltaError(`ADDED names ${requirement.name}, which the spec already holds`);
  }
}

/**
 * Applies a delta in OpenSpec's order: RENAMED, REMOVED, MODIFIED and ADDED.
 * @param {Requirement[] | undefined} spec the requirements of the capability, or undefined when it
 *   has no spec yet
 * @param {Delta} delta
 * @returns {Requirement[]} the requirements after the delta; `spec` stays as it was
 * @throws {DeltaError} when OpenSpec would refuse to merge it
 */
export function applyDelta(spec, delta) {
  if (spec === undefined && delta.modified.length + delta.renamed.length > 0) {
    throw new DeltaError('MODIFIED and RENAMED need an existing spec');
  }
  const merged = [...(spec ?? [])];
  delta.renamed.forEach((rename) => applyRename(merged, rename, delta.source));
  delta.removed.forEach((name) => applyRemoval(merged, name));
  delta.modified.forEach((requirement) => applyModification(merged, requirement));
  delta.added.forEach((requirement) => applyAddition(merged, requirement));
  return merged;
}

/**
 * Lists the requirements that a delta states, without merging it.
 * @param {Requirement[]} spec the requirements of the capability, for the scenarios of a rename
 * @param {Delta} delta
 * @returns {Requirement[]} those it changes, adds and renames
 */
export function statedBy(spec, delta) {
  const stated = [...delta.modified, ...delta.added];
  const renamed = delta.renamed
    .filter(({ to }) => !stated.some(({ name }) => name === to))
    .map(({ from, to }) => {
      const current = spec.find(({ name }) => name === from);
      return { name: to, source: delta.source, text: current?.text ?? '', scenarios: current?.scenarios ?? [], raw: '' };
    });
  return [...renamed, ...stated];
}
