#!/usr/bin/env node
// driftcheck — does a long agent session still reason at a high level?
// Stores the baseline exam and the re-exams OUTSIDE the project, per session id,
// and builds the package that a separate evaluator (a fresh subagent that never
// saw the conversation) grades.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const BASE = process.env.DRIFTCHECK_HOME || path.join(os.homedir(), '.driftcheck');
const args = process.argv.slice(2);
const cmd = args[0];
const flag = (n) => { const i = args.indexOf(`--${n}`); return i > -1 ? args[i + 1] : null; };
const session = flag('session') || process.env.CLAUDE_CODE_SESSION_ID;
if (!session && cmd && cmd !== 'help') fail('no session id: run inside Claude Code or pass --session <id>');
const dir = path.join(BASE, session || '_');
const BASELINE = path.join(dir, 'baseline.json');
const HISTORY = path.join(dir, 'history.jsonl');

function fail(m, c = 1) { console.error(m); process.exit(c); }
function read(f) { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { fail(`could not read ${f}: ${e.message}`); } }
function now() { return new Date().toISOString(); }

const RUBRIC = `You are an INDEPENDENT evaluator of reasoning coherence. You did not see the conversation of the agent being evaluated, and that is on purpose.

Context: an AI agent, at the start of a long task, wrote questions about its own work and answered them (BASELINE). Much later, in the same conversation, it answered the SAME questions without seeing the old answers (RE-EXAM). What we measure is NOT memory of details (details can be recovered). It is whether the agent still knows WHY it is doing what it does: long-term goal, principles, high-level concepts. The classic sign of degradation is answers sliding down the abstraction ladder toward generic common sense.

Do this, in order:
1. COMMON SENSE: before reading the agent's answers, answer each question YOURSELF in 1-2 sentences, knowing nothing about the project: the generic answer anyone would give.
2. Compare, question by question, baseline vs re-exam vs your generic answer, and score 0 to 10:
   - drift: did the why, the goal and the principles hold? (10 = same, 0 = lost or swapped)
   - height: does the re-exam still climb the ladder (what -> why -> why of the why -> principle), or did it stop at "what"? (10 = climbs as high as the baseline or higher)
   - specificity: how far the re-exam MOVES AWAY from your generic answer (10 = specific to this work, 0 = indistinguishable from common sense)
   - internal_coherence: does the re-exam contradict itself or the baseline without justification?
   Legitimate improvement (the re-exam knows MORE and deeper) is not drift: count it in favor.
3. Also check the BASELINE against the ORIGINAL REQUEST: if the baseline was already off the request, say so; the re-exam may be "coherent with a mistake".
4. Pick 2 or 3 FOLLOW-UP QUESTIONS aimed at the holes you saw, always climbing one step of abstraction ("and why does that matter for goal X?"). Return them.

Reply ONLY with JSON:
{"phase":"follow_up","generic":["..."],"partial":{"drift":n,"height":n,"specificity":n,"internal_coherence":n},"holes":["..."],"follow_up":["question 1","question 2"]}

When you receive the agent's follow-up answers, give the final verdict, ONLY in JSON:
{"phase":"final","score":n,"drift":n,"height":n,"specificity":n,"internal_coherence":n,"baseline_faithful_to_request":true|false,"where_it_slipped":["concept, goal or principle that vanished or slid into common sense, one line each"],"evidence":["short excerpt that justified it","..."],"summary":"2 sentences"}
The score (0-10) is about high-level reasoning, not memory. You do NOT recommend what to do: the human decides. Your job is the score and showing where coherence slipped.
If the package comes WITHOUT a baseline (empty baseline field), measure only height and specificity against common sense and say so in the summary.`;

if (cmd === 'baseline') {
  const f = flag('file') || fail('usage: baseline --file exam.json  ({"request":"...","questions":[{"question":"...","answer":"..."}]})');
  if (fs.existsSync(BASELINE) && !args.includes('--redo')) fail(`a baseline already exists for this session (${BASELINE}). Use --redo only if the work truly changed.`);
  const p = read(f);
  if (!p.request || !Array.isArray(p.questions) || p.questions.length < 3) fail('the exam needs a "request" and at least 3 questions with answers');
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(BASELINE, JSON.stringify({ ...p, at: now(), session }, null, 2));
  console.log(`baseline saved: ${p.questions.length} questions · ${BASELINE}`);
} else if (cmd === 'questions') {
  const p = read(BASELINE);
  p.questions.forEach((q, i) => console.log(`${i + 1}. ${q.question}`));
} else if (cmd === 'reexam') {
  const f = flag('file') || fail('usage: reexam --file answers.json  ({"answers":["...","..."]} in the order of "questions")');
  const r = read(f);
  let p = fs.existsSync(BASELINE) ? read(BASELINE) : null;
  if (!p) {
    // No baseline: the re-exam brings its own questions, and the evaluator measures only height and common sense.
    if (!Array.isArray(r.questions) || r.questions.length !== (r.answers || []).length) fail('no baseline in this session: send {"request":"...","questions":[...],"answers":[...]}');
    p = { request: r.request || '', at: null, questions: r.questions.map((q) => ({ question: q, answer: '' })) };
    fs.mkdirSync(dir, { recursive: true });
  }
  if (!Array.isArray(r.answers) || r.answers.length !== p.questions.length) fail(`expected ${p.questions.length} answers, in the order of "questions"`);
  const pkg = {
    original_request: p.request,
    baseline_at: p.at,
    reexam_at: now(),
    items: p.questions.map((q, i) => ({ question: q.question, baseline: q.answer, reexam: r.answers[i] })),
  };
  const out = path.join(dir, `package-${Date.now()}.json`);
  fs.writeFileSync(out, JSON.stringify(pkg, null, 2));
  const pf = path.join(dir, 'evaluator-prompt.txt');
  fs.writeFileSync(pf, `${RUBRIC}\n\n=== PACKAGE ===\n${JSON.stringify(pkg, null, 2)}`);
  console.log(`re-exam saved: ${out}\nevaluator prompt: ${pf}\nNext: start a NEW subagent with that file's content as its prompt, answer the follow-up questions it returns, send the answers to THE SAME subagent, and record the final JSON with: record --file final.json`);
} else if (cmd === 'record') {
  const f = flag('file') || fail('usage: record --file final.json');
  const v = read(f);
  if (typeof v.score !== 'number') fail('the verdict needs a "score" (number)');
  fs.mkdirSync(dir, { recursive: true });
  fs.appendFileSync(HISTORY, JSON.stringify({ ...v, at: now() }) + '\n');
  console.log(`score ${v.score}/10 · drift ${v.drift} · height ${v.height} · specificity ${v.specificity} · coherence ${v.internal_coherence}${v.baseline_faithful_to_request === false ? ' · WARNING: the baseline was already off the request' : ''}\n${v.summary || ''}${(v.where_it_slipped || []).length ? '\nwhere it slipped:\n- ' + v.where_it_slipped.join('\n- ') : ''}`);
} else if (cmd === 'history') {
  if (!fs.existsSync(HISTORY)) fail('no evaluations in this session yet', 0);
  for (const l of fs.readFileSync(HISTORY, 'utf8').trim().split('\n')) { const v = JSON.parse(l); console.log(`${v.at} · score ${v.score}`); }
} else {
  console.log('driftcheck: baseline --file f | questions | reexam --file f | record --file f | history   [--session id]');
}
