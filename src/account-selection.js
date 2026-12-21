'use strict';

async function selectAccount(account, { vscode, gh, state, refresh }) {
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
    void vscode.window.showErrorMessage(error.message);
    await refresh();
  } finally {
    state.switching = false;
  }
}

function verifySwitch(vscode, state, current) {
  if (state.error) {
    void vscode.window.showWarningMessage(`The switch command completed, but the account could not be verified: ${state.error}`);
    return;
  }
  const active = state.accounts.find(item => item.active);
  if (!active || active.login.toLowerCase() !== current.login.toLowerCase()) {
    void vscode.window.showWarningMessage('The switch command completed, but the selected account is not reported as active.');
  }
}

async function pickAccount({ vscode, gh, state, refresh }, addAccount) {
  if (!await refreshOrShowError(vscode, state, refresh)) return;
  const picks = state.accounts.map(account => ({
    label: account.login || 'Unknown account',
    description: [account.active ? 'Active' : '', account.state !== 'success' ? account.state : ''].filter(Boolean).join(' · '),
    account
  }));
  picks.push({ label: '$(add) Add account...', description: '', account: undefined });
  const selection = await vscode.window.showQuickPick(picks, { title: 'GitHub CLI accounts on github.com' });
  if (!selection) return;
  if (selection.account) await selectAccount(selection.account, { vscode, gh, state, refresh });
  else await addAccount({ vscode, gh, state, refresh });
}

async function refreshOrShowError(vscode, state, refresh) {
  await refresh();
  if (!state.error) return true;
  void vscode.window.showErrorMessage(state.error);
  return false;
}

module.exports = { pickAccount, selectAccount };
