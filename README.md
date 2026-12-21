# GitHub CLI Account Switcher

A VS Code extension that shows the active **GitHub CLI** account in the status bar and lists accounts in an Activity Bar view. Click an inactive account to switch, or click the status bar to choose an account or add one.

## Getting started

1. Install a recent [GitHub CLI](https://cli.github.com/) with support for `gh auth switch` and `gh auth status --json hosts`. Ensure `gh` is on the PATH used by VS Code. The extension runs it in the background; no terminal commands are needed.
2. Open this folder in VS Code and press **F5** to launch an Extension Development Host. The extension is implemented in TypeScript and has no runtime npm dependencies.
3. Open **GitHub CLI Accounts** in the Activity Bar. Use **+** to add an account with VS Code's GitHub sign-in. Follow the VS Code and browser prompts, and choose the intended GitHub account in your browser.
4. Click an inactive account to switch it. The status bar shows the active account and opens an account picker when clicked.
5. To remove an account from GitHub CLI, use the trash icon on its row and confirm. Removing the active account may cause GitHub CLI to select another saved account.

The view refreshes on window focus, every minute, after sign-in, and on demand. A status check contacts GitHub for each account and reports authentication problems. The extension requests `--no-refresh` where supported; older versions do not support this option. If the CLI does not provide the active account's name, the extension requests the authenticated user profile; GitHub CLI may refresh credentials for that request.

## Security and scope

- Sign-in uses VS Code's GitHub authentication provider and requests `repo`, `read:org`, and `gist`, the minimum scopes required by GitHub CLI. The extension passes the resulting token to `gh` over standard input, not a command line or terminal, and does not save or log it itself. VS Code and GitHub CLI each store the credential; GitHub CLI normally uses the operating system credential store, but can fall back to plaintext if secure storage is unavailable. The extension warns before sign-in.
- Switching changes the active `gh` account for **github.com** in the GitHub CLI configuration used by VS Code. Other processes sharing that configuration may be affected. It does not sign out or delete any account.
- Removing an account removes its local GitHub CLI authentication only; it does not revoke the token or remove the VS Code authentication session. Other saved GitHub CLI accounts are not removed.
- If `GH_TOKEN` or `GITHUB_TOKEN` is present in VS Code's environment, it takes precedence over stored GitHub CLI accounts. The extension reports the override and prevents switching, adding, or removing accounts. Remove the variable from the environment and restart VS Code to use stored accounts.
- Signing in adds a VS Code GitHub authentication session. Switching an account does **not** switch VS Code's GitHub authentication provider, Copilot, browser sessions, Git commit author, or other credential helpers. Git operations may use a different credential or SSH key depending on Git configuration.
- The extension runs on the VS Code UI host. In remote windows, its `gh` configuration and environment can differ from those in a remote terminal. The extension currently supports github.com only.

## Development

Install Node.js 26 and run `npm ci`, then run `npm run lint`, `npm test`,
`npm run package`, and `npm run ratchet` for the checks used on pull requests.
The package command creates a VSIX locally; it does not publish the extension.
The test command compiles both source and test TypeScript before running the Node test suite.
The ratchet compares changed source files with `origin/main`, which must be
available locally with its history.

See [CONTRIBUTING.md](CONTRIBUTING.md) for contribution guidelines, the
[release process](RELEASE.md) for versioning and distribution, the
[Code of Conduct](CODE_OF_CONDUCT.md) for community expectations, and
[SECURITY.md](SECURITY.md) for vulnerability reporting. This project is
licensed under the [MIT License](LICENSE).
