import type * as vscodeType from 'vscode';
import type { Actions, ExtensionState } from './types';

export async function addAccount({ vscode, gh, state, refresh }: Actions): Promise<void> {
  if (state.switching) return;
  state.switching = true;
  try {
    await refresh();
    if (state.error) {
      void vscode.window.showErrorMessage(state.error);
      return;
    }
    if (gh.hasEnvironmentOverride(state.accounts)) {
      void vscode.window.showWarningMessage('GH_TOKEN or GITHUB_TOKEN overrides GitHub CLI authentication. Remove it from the VS Code environment and restart VS Code before adding an account.');
      return;
    }
    const choice = await vscode.window.showInformationMessage(
      'Sign in with VS Code and give GitHub CLI access to this account? GitHub CLI requires repo, read:org and gist permissions. VS Code and GitHub CLI will each store the credential; GitHub CLI may fall back to plaintext if secure storage is unavailable.',
      { modal: true },
      'Continue'
    );
    if (choice !== 'Continue') return;
    const session = await getSession(vscode);
    if (!session) return;
    await gh.addAccount(session.accessToken);
    await refresh(true);
    reportAddedAccount(vscode, state, session);
  } catch (error) {
    void vscode.window.showErrorMessage(`Could not add the account. ${error instanceof Error ? error.message : String(error)}`);
  } finally {
    state.switching = false;
  }
}

async function getSession(vscode: Actions['vscode']): Promise<vscodeType.AuthenticationSession | undefined> {
  try {
    return await vscode.authentication.getSession('github', ['repo', 'read:org', 'gist'], { forceNewSession: true });
  } catch {
    void vscode.window.showWarningMessage('GitHub sign-in was cancelled or failed. Check the VS Code sign-in prompts and try again.');
    return undefined;
  }
}

function reportAddedAccount(vscode: Actions['vscode'], state: ExtensionState, session: vscodeType.AuthenticationSession): void {
  if (state.error) {
    void vscode.window.showWarningMessage(`The account was saved, but could not be verified: ${state.error}`);
    return;
  }
  const account = state.accounts.find(item => item.login.toLowerCase() === session.account.label.toLowerCase());
  if (!account) {
    void vscode.window.showWarningMessage('The account was saved, but it does not appear in the GitHub CLI account list.');
  } else if (/[/\\]hosts\.ya?ml$/i.test(account.tokenSource)) {
    void vscode.window.showWarningMessage(`Added ${account.login}, but GitHub CLI reports that its credential is stored in a configuration file rather than the system credential store.`);
  } else {
    void vscode.window.showInformationMessage(`Added ${account.login} to GitHub CLI.`);
  }
}
