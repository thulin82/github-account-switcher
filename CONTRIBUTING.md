# Contributing

Contributions and feedback are welcome. For substantial changes, open an issue
first to discuss the approach. Search existing issues before reporting a bug
or proposing a feature. Please follow the [Code of Conduct](CODE_OF_CONDUCT.md).

## Development

1. Install Node.js 26, VS Code, and a recent [GitHub CLI](https://cli.github.com/).
2. Clone the repository and open it in VS Code.
3. Run `npm ci` to install the development tools.
4. Press **F5** to launch an Extension Development Host.
5. Run the same checks as pull requests:

   ```sh
   npm run lint
   npm test
   npm run package
   npm run ratchet
   ```

   The packaging check creates `github-account-switcher.vsix` in the project
   root. It does not publish the extension. The code-ratchet check compares
   changed JavaScript files against their scores at the merge base with
   `origin/main`; fetch that branch and its history before running it. It fails
   if a file's score decreases or a new file scores below 10. Run
   `npm run ratchet -- --list` to see existing findings, and consult the
   [code-ratchet documentation](https://github.com/johanpearson/code-ratchet)
   for interpreting or explicitly accepting findings. Pull requests show
   findings as annotations in the code-ratchet check.

See the [README](README.md) for setup, authentication behavior, and security
considerations. The extension has no runtime npm dependencies.

## Pull requests

Describe the change and link any related issue. Add or update tests when
behavior changes, run the checks above, and describe the checks you performed.
Keep changes focused and avoid including credentials, tokens, or private data.
Use the pull request template to help reviewers understand the change.

For vulnerabilities, see [SECURITY.md](SECURITY.md).
