'use strict';

async function removeAccount(item, { vscode, gh, state, refresh }) {
  if (state.switching) return;
  if (!hasAccountItem(item)) return;
  state.switching = true;
  try {
    const dependencies = { vscode, gh, state, refresh };
    if (!await canManageAccounts(dependencies)) return;
    const current = state.accounts.find(account => account.login === item.account.login);
    if (!current) {
      void vscode.window.showWarningMessage('That account is no longer available. Refresh and try again.');
      return;
    }
    if (!await confirmRemoval(vscode, current)) return;
    if (!await canManageAccounts(dependencies)) return;
    const confirmed = state.accounts.find(account => account.login === current.login);
    if (!accountUnchanged(gh, state, confirmed, current)) {
      void vscode.window.showWarningMessage('GitHub CLI accounts changed. Review the account list and try again.');
      return;
    }
    await removeConfirmedAccount(dependencies, confirmed);
  } finally {
    state.switching = false;
  }
}

function hasAccountItem(item) {
  return Boolean(item && item.account && item.account.login);
}

async function canManageAccounts({ vscode, gh, state, refresh }) {
  await refresh();
  if (state.error) {
    void vscode.window.showErrorMessage(state.error);
    return false;
  }
  if (!gh.hasEnvironmentOverride(state.accounts)) return true;
  void vscode.window.showWarningMessage('GH_TOKEN or GITHUB_TOKEN overrides GitHub CLI authentication. Remove it from the VS Code environment and restart VS Code before removing an account.');
  return false;
}

function accountUnchanged(gh, state, confirmed, current) {
  return !gh.hasEnvironmentOverride(state.accounts) && Boolean(confirmed) && confirmed.active === current.active;
}

async function confirmRemoval(vscode, account) {
  const activeNotice = account.active ? ' This is the active account; GitHub CLI may select another saved account.' : '';
  const choice = await vscode.window.showWarningMessage(
    `Remove ${account.login} from GitHub CLI on github.com?${activeNotice} This removes local authentication only; it does not revoke the token or sign out of VS Code.`,
    { modal: true },
    'Remove'
  );
  return choice === 'Remove';
}

async function removeConfirmedAccount({ vscode, gh, state, refresh }, account) {
  try {
    await gh.removeAccount(account.login);
  } catch (error) {
    void vscode.window.showErrorMessage(`Could not remove ${account.login} from GitHub CLI. ${error.message}`);
  } finally {
    await refresh();
  }
  if (state.error) {
    void vscode.window.showWarningMessage(`The account list could not be refreshed: ${state.error}`);
  }
}

module.exports = { removeAccount };
