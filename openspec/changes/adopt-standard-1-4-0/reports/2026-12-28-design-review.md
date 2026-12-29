# Design review of the plan, 2026-12-28

The eight specialists read the plan before the first test (tasks 2.1 to 2.5). Each one reads a frozen commit, in a session that did not write the plan, and changes no file. Before a finding changed the plan, its claim was checked again: in the files that it names, or by running it. Then the reviewer read the change.

## `software-architect`

First and alone, on `bc8eaf5`, in a session of its own. Its second reading, on `9674691`, brought two more. Findings in all: 0 critical, 4 high, 4 medium, 4 low. None changed an approach.

| Id | Severity | What it found | How it was checked again | What changed |
|---|---|---|---|---|
| SA-1 | High | Seven relative links leave the folder of an open change. They break when the folder is archived, one level deeper, and the pull request of an archive may not repair them | The rules of the link check ran over each folder as if it were archived: 1, 4 and 2 links break, in three changes. The review check accepts no edit there but `tasks.md`, new reports, the release scope and the main specs | D13 and task 5.7: links that leave the folder are written from the root, and the link check judges each active change as archived |
| SA-2 | High | The rule "Keep `changes[]` sorted by `change`" (registries, section 1) had no task. The trace check applies the deltas in the order of that list, so the sorted list can turn a right repository red | Two cases ran in the trace check of the project, each in both orders: one of the two orders fails | The list is sorted (task 0.4). D6 and task 5.2: that order decides nothing. The first way to do it was wrong (SA-11) |
| SA-3 | High | Seven faults of the workflow could pass the planned tests, and a pull request would then merge without its reviews or without another gate | Read in the workflow, in the skeleton of the standard and in the helper of the tests, which starts `sh` where GitHub starts `bash -e` | D5 names the seven faults. The tests run the scripts of the guard and of `ci-required` with `bash -e` (tasks 4.1 to 4.3) |
| SA-4 | Medium | Rule 6 did not say what happens with the delta of a planned change. Read word for word, it would take the old scenarios of a modified requirement out of the count | Three cases ran in the trace check of the project | D6 and task 5.4: the delta is not applied to what is counted, it is listed from a copy, and what OpenSpec would refuse still fails |
| SA-5 | Medium | "Written" and "cannot be read" were not exact: a red run that quotes an expression of GitHub would not count as written, and valid JSON of another form was not covered | The program of the standard was asked with both texts: it takes `{{x}}` for a placeholder, and `${{ x }}` not | D6 has the four states of a record and says what "written" means. The report shows the state of each change (tasks 5.3 and 5.4) |
| SA-6 | Medium | `own-paths.json` missed files of five specialists | The program ran over each file that the finding names, with the old patterns and with the new ones: 18 wrong answers before, none after | D4 has the 23 patterns and four cases for their test (task 3.2) |
| SA-7 | Medium | The owner's answers came after the fingerprint and would make the reviews void. A repair that comes down the stack can change the diff. A fixed commit as the base goes wrong when the parents move | Read in the program: the fingerprint leaves out only the record, the tasks, the reports and the release scope | The questions move to task 2.6. D1 says who reads a resolved conflict. The base is computed |
| SA-8 | Low | A merged change that is not archived can block one that renames its scenarios | Read in the program: a record that a pull request touches is judged there | D6: the message says to archive it first |
| SA-9 | Low | Importing the standard's `slug` breaks two tests that copy only some folders, and one check had no command | Read in both tests | Task 5.1 names them. Task 5.6 runs the check on a copy with a planned change |
| SA-10 | Low | Two tasks needed the pull request before the task that opens it | Read in the tasks | Task 0.6: the branch goes to GitHub with its draft now |
| SA-11 | High | The rule that came from SA-2, "the first order that OpenSpec accepts", can bring back a requirement that a change removed, because OpenSpec accepts a removal that finds nothing. A text that is too long can also pass behind a shorter one | An invented change that removes a requirement ran in the trace check over this project's specs. With the sorted list, one name fails, as it should, and another passes. In 964 groups of two and three operations, the first accepted order gives other keys in 371, and the corrected rule in none | D6 and task 5.2: every accepted order has to give the same keys, or the check fails and asks for the archive. The limit of the text holds for each delta |
| SA-12 | Low | The fingerprint can change without a conflict, when `main` changes a line within three lines of one of this change's | The rule is in the standard (registries, section 7) | D1 and task 11.3 name that case too |

**The second reading** closed eight findings as they were. SA-2 goes on in SA-11. For SA-9, task 5.6 lacked the scope of the planned change in the copy: with the scope that it has today, the check passed before anybody wrote rule 6.

Added by the author in the same pass:
- an accepted finding of the secret scan that is still in a file is named without a commit, because each merge shows it again under its own id (D5);
- the prompt of each review names the new definition, because the agent tool loads the one of the main checkout (D3);
- what a public release is for this product (D10), and which code each auditor read (D11).
