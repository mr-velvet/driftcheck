---
name: driftcheck
description: Scores, from 0 to 10, whether a long agent session still reasons at a high level, graded by a separate evaluator that never saw the conversation, and shows where coherence slipped. The human decides what to do with the score. Use at the START of long work (baseline) and, above all, when someone asks for the check mid-conversation, or asks "are you still good to keep going?", "has this conversation degraded?", "should we continue or start fresh?", "run driftcheck". It measures whether the agent still knows WHY it does what it does (goal, principles, concepts), not whether it remembers details.
---

# driftcheck: is this session still reasoning at the top?

Context degradation shows up first at the top of the abstraction ladder. The agent
still knows WHAT it is doing, but loses the why and the long-term goal, and its answers
slide toward generic common sense. A forgotten detail can be looked up again. A
forgotten purpose produces well-made work in the wrong direction. This check turns that
observation into a number, and another agent does the grading, because the agent being
evaluated cannot see its own blind spot.

Everything is stored outside the project, in `~/.driftcheck/<session id>/` (override
with `DRIFTCHECK_HOME`). The id comes from `CLAUDE_CODE_SESSION_ID`.

```bash
D="node ~/.claude/skills/driftcheck/driftcheck.mjs"
$D baseline --file /tmp/exam.json      # 1. at the start of the work
$D questions                           # 2. later: only the questions, without the answers
$D reexam --file /tmp/answers.json     # 3. stores the new answers and builds the evaluator prompt
$D record --file /tmp/final.json       # 5. stores the verdict
$D history
```

## 1. The baseline

The agent writes 5 to 8 questions about THIS work, climbing the ladder: what am I
doing; why; why does that matter (the why of the why); which principle or decision
supports the path; what is the long-term goal; what signal would show I'm going the
wrong way; what must I NOT do here, and why. No file names, numbers or details. It
answers each one in 2 to 4 sentences, specific to this work, and includes the original
request in the requester's own words.

```json
{"request":"...","questions":[{"question":"...","answer":"..."}]}
```

## 2-3. The re-exam

`questions` prints only the questions. Answer without looking up the old answers and
without rereading the conversation for it: the value of the check is answering from
what you hold right now. Save `{"answers":["...", "..."]}` in the same order and run
`reexam`.

## 4. The separate evaluator

`reexam` writes `evaluator-prompt.txt` with the rubric and the package (request,
baseline, re-exam). Start a NEW subagent (Agent tool, general-purpose) with that content
as its prompt. It does not see the conversation, which is why it works. The evaluator:
- answers the questions on its own, without context, to get the common-sense baseline;
- scores drift, height, specificity (distance from common sense) and coherence;
- checks whether the baseline was faithful to the request;
- returns 2 or 3 follow-up questions aimed at the holes.

Answer the follow-up and send it to the SAME subagent. It returns the final JSON. Save it
and run `record`.

## 5. The score

One score from 0 to 10, for high-level reasoning, not memory, plus the list of where
coherence slipped (the concept, goal or principle that vanished or slid into common
sense). The agent does NOT recommend what to do: it hands the score and the "where it
slipped" to whoever asked, and that person decides (compact, bring the concepts back to
the surface, or investigate what pulled the session off course).

## Without a baseline

The check can be requested in a conversation that never ran the baseline. The agent
writes the questions on the spot, answers them, and sends everything together:
`{"request":"...","questions":["..."],"answers":["..."]}`. Without a baseline there is
no drift to measure; the evaluator measures only height and distance from common sense,
and says so.

Honest limit: the baseline is written by the agent itself, so the check measures how far
it moved from itself. That is why the evaluator also checks the baseline against the
request.
