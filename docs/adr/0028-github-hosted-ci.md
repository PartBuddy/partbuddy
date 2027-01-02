---
status: accepted
date: 2027-01-02
---

# CI on GitHub-hosted runners

## Context and Problem Statement

[ADR 0022](0022-self-hosted-ci-runner.md) put the pull request checks on our own server because the
repository was private and the included minutes ran out. It asks for the way back once the repository
is public, which it has been since November 2026. Two things had become costly by then:

* The checks shared one machine with local builds and tests. To keep them from disturbing each other,
  only one pull request was checked at a time. Between 30 December and 2 January, 172 merges waited
  about 90 hours for their turn, for about 30 hours of checks.
* Code from pull requests ran on our own hardware.

## Decision Outcome

All Linux jobs run on standard GitHub-hosted runners (`ubuntu-24.04`). They are free and unlimited in
public repositories, have four cores and 16 GB, and 20 jobs run at once on GitHub Free
(docs.github.com, checked 2027-01-02).

* The desktop flows run as shards, each on its own machine.
* Git LFS downloads are limited to 10 GiB a month on GitHub Free, also from Actions. The fixtures
  therefore come from the Actions cache (`.github/actions/fixtures`), which `caches.yml` fills on main.
* The SolidCraft contract tests and the website screenshots stay on the self-hosted Windows runner
  (label `partbuddy-shots`), because they need an installed SolidCraft. They start only by hand or after
  a release, never from a pull request.

### Consequences

* Good: pull requests no longer wait for each other, and local work no longer makes checks slow or red.
* Good: the checks of a pull request no longer run on our own machine.
* Bad: if the repository becomes private again, the included minutes apply and this has to be revisited.
