# Releasing

A release is a signed tag `vX.Y.Z` on `main`. Pushing it runs [`.github/workflows/release.yml`](../.github/workflows/release.yml), which publishes the GitHub release that both install channels and the [consumer guide](CONSUMING.md) point to.

## Where things are published

| Channel | Reads from | What a release changes for it |
|---|---|---|
| Claude Code marketplace (`/plugin marketplace add victorkambi/security-guidance`) | `main`, or `#vX.Y.Z` when pinned | Users get a new copy only when the `version` in `plugin.json` changes. |
| `npx skills add victorkambi/security-guidance[@vX.Y.Z]` | the repo at `main` or the tag; `skills.sh.json` lists the skill folders | Pinned installs move when users re-add at the new tag; unpinned ones follow `main` with `npx skills update`. |
| GitHub release | the tag | Notes, two skill zips without `evals/`, `SHA256SUMS`. |
| `<plugin>--v<version>` tags | pushed by you with the release tag (the workflow warns when they are missing; its token cannot create refs that contain workflow files) | Claude Code resolves other plugins' dependency ranges against them. |

`directory/` holds a generated edition of both plugins without scripts, for Anthropic's plugin directory. It is submitted there by hand and is not in the marketplace, the release zips or `skills.sh.json`. The directory follows `main`, so keep "Auto-publish passing versions" off in the portal: with it on, each weekly refresh commit can go live there without a release. After a release, select **Publish** on each plugin's page.

There is no npm package. Both installers read GitHub directly, and `get` fetches OWASP pages from GitHub at runtime anyway, so an npm copy would add a registry, a token and a second thing to keep in sync without changing what users get. Reconsider if the page text is ever bundled for offline use, or if a standalone `npx` CLI for people (not agents) becomes a goal.

## Version rule

From the README: the project stays on **0.x**. Renamed or removed ids (breaking) and new upstream content bump the **minor** version; index or wording fixes bump the **patch**. SemVer allows breaking changes in 0.x minors, and `^0.6` ranges in npm and Claude Code already stop at 0.7.0. The version number does not tell breaking from new content, so the notes must: they flag removed ids, and a breaking release needs a `BREAKING CHANGE:` footer in at least one commit.

The version lives in each `plugins/*/.claude-plugin/plugin.json` (both plugins release together). The marketplace entries carry no version: Claude Code reads `plugin.json` first and warns when both are set.

## Steps

1. Get `main` to the state you want to ship: upstream adoptions per [UPSTREAM.md](UPSTREAM.md), `npm test` green.
2. Preview the notes: `node scripts/release.mjs notes --version X.Y.Z`. Check the upstream table, removed ids and the commit list.
3. Bump: `node scripts/release.mjs bump X.Y.Z`. It sets both `plugin.json` versions, rebuilds `directory/` and writes the `CHANGELOG.md` entry. Review the diff, then `npm test`.
4. Commit as `chore: release X.Y.Z`, signed, and merge it into `main`.
5. Tag the release commit. Push the per-plugin tags first, so the release run finds them, then the release tag on its own:
   ```sh
   git push origin main
   git tag -s vX.Y.Z -m vX.Y.Z
   tags="$(node scripts/release.mjs plugin-tags)"
   for t in $tags; do git -c tag.gpgSign=false tag "$t" vX.Y.Z^{}; done   # lightweight even with tag.gpgSign=true
   git push origin $tags
   git push origin vX.Y.Z
   ```
6. Watch the **Release** run. It refuses a tag that disagrees with the manifests or isn't on `main`, runs the tests at the tag, writes the notes to the job summary, then publishes. Re-run it from the Actions tab (input: the tag) to regenerate notes or assets; it updates the release in place.

## What the notes contain

`scripts/release.mjs notes` compares the release with the previous one (tag `v<prev>`, or the commit that set the previous version when there is no tag):

- **Upstream sources:** one row per source and plugin (MASTG, MASVS, MASWE, ASVS, TCASVS, WSTG, CWE) with the previous and new pin, and for moved OWASP pins a GitHub compare link and, for tags, the upstream release notes link. This is the answer to "what changed in MASTG since the last release".
- **Index changes:** entry counts per kind, and ids removed (breaking), newly deprecated, added, added as deprecated stubs, and retitled, plus mapping links gained or lost. Built from the committed `data/index.json` files at both refs with `scripts/index-diff.mjs`.
- **Repository changes:** Conventional Commits since the previous release grouped by type, with breaking changes (`!` or `BREAKING CHANGE:`) first. Release commits are skipped and weekly `chore(index): refresh from upstream` commits are counted, not listed.
- **Install this version:** the pinned commands for both channels (GitHub release only).

Commit subjects become the notes word for word, so their wording rules (short, one action, STE) live in AGENTS.md under "Commits" and CI checks them with `scripts/commit-check.mjs`. Fix a bad subject before the release: an unpushed commit with `git commit --amend` or `git rebase -i`; a pushed one by editing the GitHub release text after publishing (CHANGELOG.md keeps the original).

## Backfilling and first release

`CHANGELOG.md` was generated for 0.2.0 to 0.5.0 from history with `node scripts/release.mjs changelog --backfill`. A tag push runs the workflows of the tagged commit, and commits before `release.yml` existed have none, so pushing a tag for an older version starts no run. To publish those, tag the commit that set the version, push the tag, then run **Release** by hand with the tag as input (`gh workflow run release.yml --ref main -f tag=vX.Y.Z`). The same applies when more than three tags are pushed at once, since GitHub then sends no push events. Versions with commits:

| Version | Commit |
|---|---|
| 0.2.0 | `dc67510` |
| 0.3.0 | `14050c3` |
| 0.4.0 | `d287976` |
| 0.5.0 | `11e39c1` (tagged and published 2026-12-10) |
| 0.6.0 | `4509753` (tagged and published 2026-12-10) |

The workflow takes its tooling from `main`, so older tags publish with today's notes format; it marks only the newest version as the latest release.

## Weekly refreshes and users

The weekly `refresh-index` job commits new MASTG and CWE metadata to `main` without changing the version. Claude Code marketplace users therefore see it only at the next release. If that gap matters, cut a patch release after refreshes that add ids; the notes for it will list exactly what the refreshes changed.
