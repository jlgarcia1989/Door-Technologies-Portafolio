# Design review of the plan, 2026-12-28

The eight specialists read the plan before the first test (tasks 2.1 to 2.5). Each one reads a frozen commit, in a session that did not write the plan, and changes no file. Before a finding changed the plan, its claim was checked again: in the files that it names, or by running it. Then the reviewer read the change.

The ids belong to this report. The definitions of the agents use some of them for the known findings of the site, which are others.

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

**The second reading** closed eight findings as they were. SA-2 goes on in SA-11. For SA-9, task 5.6 lacked the scope of the planned change in the copy: with the scope that it has today, the check passed before anybody wrote rule 6. **The third one,** on `6b88f3f`, closed SA-9, SA-11 and SA-12, and found nothing new. The reviewer ran the corrected rule on this project's specs: the name of a change no longer decides the result.

Added by the author in the same pass:
- an accepted finding of the secret scan that is still in a file is named without a commit, because each merge shows it again under its own id (D5);
- the prompt of each review names the new definition, because the agent tool loads the one of the main checkout (D3);
- what a public release is for this product (D10), and which code each auditor read (D11).

## `application-security`

On `9674691`, in a session of its own. Its second reading, on `2c40678`, brought three more. Findings in all: 0 critical, 3 high, 7 medium, 8 low.

| Id | Severity | What it found | How it was checked again | What changed |
|---|---|---|---|---|
| AS-1 | High | Under 1.4.0 each change publishes its plan, the failure of each test and its open findings, and sends each block to GitHub at once. No text said how a change that repairs an open weakness does it. The author's last look at the record, the tasks and the reports had no task either | Read in the mandatory steps, in section 13 of the base standards, which forbids that detail in public files, and in section 7 of the standard's registries, which asks for that look | D9 has both rules. Tasks 7.1, 7.3 and 10.4 |
| AS-2 | High | The go/no-go counted only the findings of the review records, and the standard asks for zero open critical or high defects | Read in `methodology.md`, section 9: the records are counted among the defects, and are not all of them | D10 and task 7.5: four places to count from, and a dated waiver for what stays open |
| AS-3 | High | The template's rules ask before a visible browser window, and nothing stopped a hidden one on the deployed site, whose pages read the real base, or on the host's console. Three more commands of the package had no rule | Seven commands that should be denied, and nine that should stay as they are, ran against the rules in both shells. With five rules more, the seven are denied and the nine do not change | D7, D8 and tasks 6.1 and 7.2 |
| AS-4 | Medium | The question about the PowerShell tool gave a wrong cost, and one rule of the template had no equal in that shell | The documentation of the tool says that a deny rule with only a tool's name removes it. The rules were counted | D7 and tasks 2.6 and 6.1 |
| AS-5 | Medium | Two documents send a person or an agent to the branch of a pull request of Dependabot, which would make the review check ask for a record | Read in the program: every commit has to be the bot's | D9 and task 7.5 |
| AS-6 | Medium | `own-paths.json` missed files of two specialists, `.gitignore` and `AGENTS.md` among them | The seven patterns ran over the tracked files, and no rule of the program matches those paths for that specialist | D4: 30 patterns |
| AS-7 | Medium | Nothing kept the copied program equal to the standard's after this change | Read in D4 and in the workflow, which runs the program and its tests from the same pull request | D4 and task 3.1: a test holds the three hashes |
| AS-8 | Low | "No rule occurs twice" was false before this change: one rule is in the deny list and in the ask list | Counted | Task 6.1 |
| AS-9 | Medium | An `if` on the step that reads an outcome would skip it with its job green, and no planned test saw it | Read in the workflow: a step of that job already has an `if` that a run can leave false | D5, part 3, and its table |
| AS-10 | Medium | The plan kept the findings of the audit in a place that the base standards do not name | Read in section 13, whose private place is the security advisories | D11 and task 7.6 |
| AS-11 | Low | A file that gitleaks skips by its name, and that only gets another one, is never read | A throwaway repository: git prints none of its lines, and all of them with `--no-renames` | D5, part 4, and task 4.5 |
| AS-12 | Low | The design did not name what was checked of Playwright | Its data were read in npm's registry and in GitHub's advisory database | D8 |
| AS-13 | Low | The header of Dependabot's file would become false | Read in the file | Task 6.2 |
| AS-14 | Low | Until the owner makes `ci-required` a required check, the review check only informs | Read in `docs/infra/README.md` | The risks |
| AS-15 | Low | The base was taken from a reference that nobody had brought up to date | In the clone of the review it was still an older commit | The tasks start with `git fetch origin` |
| AS-16 | Medium | The waivers of design D10 named each defect by its id in the pull request. Only a critical or high one needs a waiver, so their number would tell what D11 keeps private | Read in D10, in D11 and in Article 8 of the constitution, which also wants the risk in a waiver | D10: the waiver of a private finding is written where the finding is kept |
| AS-17 | Low | The folder for the findings that are not of security needed a name of its own | `git check-ignore` says that git leaves it out | D11 and task 7.6: `artifacts/.audit/` |
| AS-18 | Low | The merge of this change is the first release under D10, and no task prepared its go/no-go | Read in the tasks | Task 11.1 |

**The second reading** closed twelve findings as they were, and found nothing in the plan that has to stay out of a public repository. Three needed more:
- **AS-1:** constitution C6.2 stands above the new rule and says the opposite. The rule is now an exception, which the owner approves by its name (D9, tasks 2.6, 7.2 and 7.3).
- **AS-5:** the plan did not say what the code reviewer of a pull request of Dependabot looks for (D9).
- **AS-12:** one line of D8 contradicted itself, and did not say where the licence was read.
