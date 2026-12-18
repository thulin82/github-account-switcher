# Release process

Releases are manually initiated from an existing tag and distributed through
GitHub Releases only. The release asset is a versioned VSIX; GitHub also
provides source archives for the tag. The workflow does not publish to the
VS Code Marketplace or Open VSX. The manifest currently uses the `local`
publisher; changing publisher or publishing elsewhere requires a separate
decision.

## Versioning

Use stable Semantic Versioning (`MAJOR.MINOR.PATCH`) and a matching
`vMAJOR.MINOR.PATCH` tag. While the major version is zero, a minor increment
can include breaking changes; use a patch increment for compatible fixes.
Once 1.0.0 is reached, increment the major version for breaking changes, the
minor version for backward-compatible features, and the patch version for
backward-compatible fixes. Prerelease versions and tags are not supported by
this workflow.

## Prepare and release

1. Choose the version and update both manifest and lockfile, for example with
   `npm version 0.2.0 --no-git-tag-version`. Review and merge those changes
   into `main` through the normal pull request process.
2. Check out the merged commit, create an annotated tag such as
   `git tag -a v0.2.0 -m "v0.2.0"`, and push it with
   `git push origin v0.2.0`. The tag must point to a commit in `main`'s
   history and match the versions in `package.json` and `package-lock.json`.
3. In **Actions > Release > Run workflow**, select the default branch and enter
   the existing tag. The workflow checks the tag and versions, installs the
   locked development dependencies, runs lint and tests, builds the VSIX,
   verifies its archive and embedded manifest, and creates a draft GitHub
   Release containing `github-account-switcher-v0.2.0.vsix`.
4. Review the draft and its automatically generated release notes. Edit them
   to explain notable features, fixes, breaking changes, and any upgrade
   instructions. Check the VSIX and, where practical, install it in VS Code
   and smoke-test the extension. Publish the draft only when ready.

To install a release asset, download the VSIX and use VS Code's
**Extensions: Install from VSIX...** command.

## Permissions and recovery

The person preparing a release needs permission to merge to `main`, push a
tag, run the workflow, and edit and publish releases. The workflow uses the
repository-provided `GITHUB_TOKEN` with `contents: write` for its release job;
no additional secret is needed. Repository or organization policies must
allow GitHub Actions to create releases. Tag protection rules may require
additional permissions or approval.

If a run fails, inspect its Actions log and fix the underlying problem.
Nothing is published automatically. If a draft was created but asset upload
or a later step failed, inspect the draft and its assets. Delete the incomplete
draft before rerunning the workflow for the same tag, or repair it manually
and review it before publishing. The workflow does not overwrite an existing
release. Do not move a tag that has been distributed: fix the problem on
`main`, increment the version, and create a new tag. If an already published
release is defective, communicate the problem in its release notes and publish
a corrected version.
