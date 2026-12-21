// code-ratchet-ignore-file duplicate-code: Account removal deliberately keeps the initial and recheck flows separate.
import type { Account, Actions } from './types';

interface AccountItem {
  account?: Account;
}

export async function removeAccount(item: AccountItem, actions: Actions): Promise<void> {
  const { state } = actions;
  if (state.switching) return;
  if (!hasAccountItem(item)) return;
  state.switching = true;
  try {
    await removeAvailableAccount(item.account, actions);
  } finally {
    state.switching = false;
  }
}

async function removeAvailableAccount(account: Account, actions: Actions): Promise<void> {
  const { vscode, state } = actions;
  if (!await canManageAccounts(actions)) return;
  const current = findAccount(state, account.login);
  if (!current) {
    void vscode.window.showWarningMessage('That account is no longer available. Refresh and try again.');
    return;
  }
  if (!await confirmRemoval(vscode, current)) return;
  await recheckAndRemove(current, actions);
}

async function recheckAndRemove(current: Account, actions: Actions): Promise<void> {
  const { vscode, gh, state } = actions;
  if (!await canManageAccounts(actions)) return;
  const confirmed = findAccount(state, current.login);
  if (!accountUnchanged(gh, state, confirmed, current)) {
    void vscode.window.showWarningMessage('GitHub CLI accounts changed. Review the account list and try again.');
    return;
  }
  if (confirmed) await removeConfirmedAccount(actions, confirmed);
}

function findAccount(state: Actions['state'], login: string): Account | undefined {
  return state.accounts.find(account => account.login === login);
}

function hasAccountItem(item: AccountItem | undefined): item is {account: Account} {
  return Boolean(item && item.account && item.account.login);
}

async function canManageAccounts({ vscode, gh, state, refresh }: Actions): Promise<boolean> {
  await refresh();
  if (state.error) {
    void vscode.window.showErrorMessage(state.error);
    return false;
  }
  if (!gh.hasEnvironmentOverride(state.accounts)) return true;
  void vscode.window.showWarningMessage('GH_TOKEN or GITHUB_TOKEN overrides GitHub CLI authentication. Remove it from the VS Code environment and restart VS Code before removing an account.');
  return false;
}

function accountUnchanged(gh: Actions['gh'], state: Actions['state'], confirmed: Account | undefined, current: Account): boolean {
  return !gh.hasEnvironmentOverride(state.accounts) && confirmed !== undefined && confirmed.active === current.active;
}

async function confirmRemoval(vscode: Actions['vscode'], account: Account): Promise<boolean> {
  const activeNotice = account.active ? ' This is the active account; GitHub CLI may select another saved account.' : '';
  const choice = await vscode.window.showWarningMessage(
    `Remove ${account.login} from GitHub CLI on github.com?${activeNotice} This removes local authentication only; it does not revoke the token or sign out of VS Code.`,
    { modal: true },
    'Remove'
  );
  return choice === 'Remove';
}

async function removeConfirmedAccount({ vscode, gh, state, refresh }: Actions, account: Account): Promise<void> {
  try {
    await gh.removeAccount(account.login);
  } catch (error) {
    void vscode.window.showErrorMessage(`Could not remove ${account.login} from GitHub CLI. ${error instanceof Error ? error.message : String(error)}`);
  } finally {
    await refresh();
  }
  if (state.error) {
    void vscode.window.showWarningMessage(`The account list could not be refreshed: ${state.error}`);
  }
}
