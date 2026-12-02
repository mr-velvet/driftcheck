# driftcheck

**Is this long agent session still reasoning at the top, or has it quietly slid into common sense?**

A Claude Code skill that scores, from 0 to 10, whether an agent still knows *why* it is doing what it does. The score comes from a separate evaluator that never saw the conversation.

## The problem

Long agent sessions don't fail loudly. Context degradation shows up first at the top of the abstraction ladder. The agent still knows *what* it's doing, but loses the *why*: the long-term goal, the principles, the decisions that shaped the path. Its answers slowly drift toward generic, reasonable-sounding common sense.

A forgotten detail can be looked up again. A forgotten purpose produces well-made work in the wrong direction, and nothing in the output warns you.

Asking the agent "are you still on track?" doesn't help. It can't see its own blind spot.

## How it works

1. **Baseline.** At the start of long work, the agent writes 5–8 questions about *this* task, climbing the ladder: what, why, why it matters, which principle holds it up, the long-term goal, what would signal a wrong turn, and what it must not do. It answers them.
2. **Re-exam.** Later, mid-session, the agent answers the same questions from what it holds *right now*, without looking back.
3. **Independent evaluator.** A fresh subagent with no access to the conversation:
   - first answers the questions itself, blind, to establish what generic common sense looks like;
   - scores **drift**, **height** (does it still climb the ladder?), **specificity** (distance from common sense) and **internal coherence**;
   - checks whether the baseline itself was faithful to the original request;
   - asks 2–3 follow-up questions aimed at the holes, then gives a final verdict.
4. **Score.** A 0–10 score for high-level reasoning, not memory, plus a list of *where it slipped*.

The tool does **not** tell you what to do. A human reads the score and decides: compact the context, bring the lost concepts back, or start fresh.

## Install

```bash
git clone https://github.com/mr-velvet/driftcheck
cp -r driftcheck/skills/driftcheck ~/.claude/skills/
```

Requires Node.js 18+. No dependencies.

## Use

Inside Claude Code, ask for it in plain language: *"run driftcheck"*, *"are you still good to keep going?"*, *"has this conversation degraded?"*. The skill drives the steps. The underlying commands:

```bash
D="node ~/.claude/skills/driftcheck/driftcheck.mjs"
$D baseline --file exam.json      # start of the work
$D questions                      # later: only the questions
$D reexam --file answers.json     # builds the evaluator prompt
$D record --file final.json       # stores the verdict
$D history
```

Data lives outside your project, in `~/.driftcheck/<session id>/`. Set `DRIFTCHECK_HOME` to change it.

### Example verdict

```
score 6/10 · drift 5 · height 6 · specificity 7 · coherence 8
The agent still knows what it is building and why, but the principle that justified
the migration order has slid into a generic "reduce risk" answer.
where it slipped:
- "no user-visible downtime" turned into "be careful", losing the constraint that ordered the steps
```

## Honest limits

- The baseline is written by the agent itself, so driftcheck measures how far the agent moved from *itself*. The evaluator also checks the baseline against the original request to catch a session that is "coherent with a mistake".
- Without a baseline, it can still run, but it measures only height and distance from common sense, not drift.
- It grades reasoning, not correctness of code. Pair it with your tests.

## License

MIT
