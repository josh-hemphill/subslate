# Subslate 2 release gates

Keep the candidate local until review. Require a Council median of at least
9.8/10 and two of three scores at or above 9.8 in every category. Record the
reviewed revision and all checks. Regrade changes. A local pass does not
authorize a tag, a failed-job rerun or publication.

## Before publishing

1. Confirm the npm trusted publisher for subslate and the JSR package link
   for @josh-hemphill/subslate both point at josh-hemphill/subslate.
   Confirm release.yml and any environment restrictions match. Use hosted
   Actions with OIDC. Restrict v* tag creation to maintainers.
2. The npm beta already exists. After explicit approval, recover JSR beta.0
   using only the failed JSR job of run 45109645364 at 70ae977. First check
   JSR is still empty and dry-run the original staged sources. If the job has
   expired or code needs changes, prepare a separately reviewed beta.1 with
   matching manifests and tag. Never reassign a tag or overwrite a version.
3. Verify each beta registry against its approved files and run clean consumer
   checks. Confirm npm latest remains 1.0.0 and beta selects the tested beta.
   Stop on any missing evidence. Use a checkout matching that version.
4. Merge to latest after review. Require green CI on the exact merged commit,
   a clean audit, synchronized versions and
   changelog, and explicit approval of SHA, version and tag before pushing
   v2.0.0. Tags trigger live publication.

## Local verification

Use Node from .node-version, npm, the pinned pnpm, Chromium and Deno 2.9.6.
Run in a clean checkout. Repeat the node-only smoke on 22.13.0, 22, 24 and 26.

```sh
set -e
pnpm install --frozen-lockfile
pnpm audit
for task in typecheck lint lint:markdown spell format:check coverage; do pnpm "$task"; done
node --test scripts/release.test.mjs
stage=$(mktemp -d)
pnpm pack --pack-destination "$stage"
pnpm exec playwright install chromium
pnpm smoke "$stage"/*.tgz
node scripts/smoke.mjs "$stage"/*.tgz --node-only
npm publish --dry-run --access public --tag dry-run "$stage"/*.tgz
pnpm stage:jsr "$stage/jsr"
(cd "$stage/jsr" && deno publish --dry-run)
GITHUB_REF_NAME=v2.0.0 node scripts/check-release.mjs npm "$stage"/*.tgz
GITHUB_REF_NAME=v2.0.0 node scripts/check-release.mjs jsr "$stage/jsr"
```

## Recovery and completion

The workflow checks npm collisions before JSR and requires JSR verification
before npm. If registry metadata is delayed, wait for propagation and inspect
both registries before approving a retry of only failed jobs. Existing versions
must match the original npm SHA-512 and JSR file hashes. Preserve the CI tarball.
Stop on differences or an unexpected dist-tag. Repair a broken immutable release
with a reviewed patch. Obtain approval before restoring an earlier npm latest.

Require successful fresh runtime and type checks on both registries, verified
npm signatures and matching workflow provenance. Confirm latest selects 2.0.0,
beta still selects the approved prerelease and the versioned unpkg default
matches dist/subslate.js before announcing availability.

## Dependency maintenance

Review 1.x separately before closing legacy Dependabot PRs. On the 2.x lock,
#12 (form-data, semantic-release npm, jsdom), #13 (shell-quote), #14 (Rollup),
#15 (minimatch), #17 (Handlebars) and #19 (Babel SystemJS) no longer apply.
The fixes for #16 (flatted) and #18 (picomatch) are already covered.
Check current alerts before closing superseded changes. Do not merge old locks.
