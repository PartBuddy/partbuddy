---
status: accepted
date: 2026-11-04
---

# Questions and plans as cards, answered outside the model

## Context and Problem Statement

For larger jobs the assistant should show a plan with Go, Change and Cancel before it builds,
and when a dimension that matters is unclear it should ask with answers to pick from (roadmap
M2a). The approval must come from the user, not from the model, and the model must not build
past an open question. An earlier plan (decision of 2026-11-04) was to hold the tool call in the
gate proxy until the user answered.

## Considered Options

* Hold the tool call open until the user presses a button (blocking)
* Return at once, show the card, and refuse every changing tool until the user's next message

## Decision Outcome

Chosen option: **return at once and refuse changes until the answer** (decided 2026-11-04,
replacing the blocking plan). `partbuddy_ask` and `partbuddy_plan` are answered by PartBuddy
itself (`main/agents/questions.ts`) for both routes. While a question is open, `execute`,
`batch`, `set_parameter`, `undo` and `redo` are refused with the next step for the model ("end
your turn"); reading tools keep working. The user's next message closes the question: a button
press is sent by the renderer as `answer {question, choice}` straight to the main process, so
the note "the user pressed Go" can only come from PartBuddy's interface, never from the model.
Typed text counts as the answer too.

**Rounds (2026-11-06, product owner).** `partbuddy_ask` asks a round of 1 to 4 questions on one
card, each with 2 to 5 answers, the model's recommendation marked (`recommended`, preselected and
shown as "Recommended"), `multiSelect` where several answers apply and a field for a different
answer. One "Answer" button sends all answers as the next message, one line per question, with
`choice: "answered"`. For a new part the model settles what matters in such rounds, one round per
turn, then shows its plan. A call with a single question outside a round is taken as a round of
one; chats saved before keep loading.

**Measuring sheet (2026-12-30).** A question may carry `measures` instead of answers: 1 to 8 sizes, each
with where to take it and an empty field with its unit. Before, the model offered typical values with one
preselected, which a user confirms without measuring. Nothing is filled in and no expected value is
named; a size left empty is sent as "not measured" and the model is told not to guess it.

**Flow held in code (2026-11-13, audit BC-18).** A plan answered without Go (Change, typed text,
Cancel) keeps the changing tools refused for the turn that answers it; the user's next message frees
them, so the user never depends on the model. Undo and redo are held only by an open question. A
design without bodies is built only after a plan got Go in the conversation; the E2E test doubles
turn this off with `PARTBUDDY_PLAN_FIRST=0`. A plan is fitted to its form rather than refused (steps
as one text, over-long texts, unknown keys), so a small model can still get one to the user. An open
question also holds `partbuddy_assembly` and `partbuddy_design_rules`. A plan may name the
`partbuddy_standard` topics it follows (`standards`); one not read in the conversation is refused.

### Consequences

* Good: no MCP time-out to tune, Stop keeps working, Claude Code and ChatGPT behave the same.
* Good: the user may answer in their own words instead of a button.
* Bad: the model has to end its turn; one that keeps going only collects refusals until it does.
