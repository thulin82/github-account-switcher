import type { Account, Actions, Refresh } from './types';

type AddAccount = (actions: Actions) => Promise<void>;

export async function selectAccount(account: Account, { vscode, gh, state, refresh }: Actions): Promise<void> {
  if (state.switching) return;
  state.switching = true;
  try {
    if (!await refreshOrShowError(vscode, state, refresh)) return;
    if (gh.hasEnvironmentOverride(state.accounts)) {
      void vscode.window.showWarningMessage('GH_TOKEN or GITHUB_TOKEN overrides the stored GitHub CLI account. Remove it from the VS Code environment and restart VS Code before switching.');
      return;
    }
    const current = state.accounts.find(item => item.login === account.login);
    if (!current) {
      void vscode.window.showWarningMessage('That account is no longer available. Refresh and try again.');
      return;
    }
    if (current.active) return;
    await gh.switchAccount(current.login);
    await refresh(true);
    verifySwitch(vscode, state, current);
  } catch (error) {
    void vscode.window.showErrorMessage(error instanceof Error ? error.message : String(error));
    await refresh();
  } finally {
    state.switching = false;
  }
}

function verifySwitch(vscode: Actions['vscode'], state: Actions['state'], current: Account): void {
  if (state.error) {
    void vscode.window.showWarningMessage(`The switch command completed, but the account could not be verified: ${state.error}`);
    return;
  }
  const active = state.accounts.find(item => item.active);
  if (!active || active.login.toLowerCase() !== current.login.toLowerCase()) {
    void vscode.window.showWarningMessage('The switch command completed, but the selected account is not reported as active.');
  }
}

export async function pickAccount({ vscode, gh, state, refresh }: Actions, addAccount: AddAccount): Promise<void> {
  if (!await refreshOrShowError(vscode, state, refresh)) return;
  const picks = state.accounts.map(account => ({
    label: account.login || 'Unknown account',
    description: [account.active ? 'Active' : '', account.state !== 'success' ? account.state : ''].filter(Boolean).join(' · '),
    account: account as Account | undefined
  }));
  picks.push({ label: '$(add) Add account...', description: '', account: undefined });
  const selection = await vscode.window.showQuickPick(picks, { title: 'GitHub CLI accounts on github.com' });
  if (!selection) return;
  if (selection.account) await selectAccount(selection.account, { vscode, gh, state, refresh });
  else await addAccount({ vscode, gh, state, refresh });
}

async function refreshOrShowError(vscode: Actions['vscode'], state: Actions['state'], refresh: Refresh): Promise<boolean> {
  await refresh();
  if (!state.error) return true;
  void vscode.window.showErrorMessage(state.error);
  return false;
}
