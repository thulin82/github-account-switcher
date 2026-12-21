import type * as vscode from 'vscode';
import type { Account, ExtensionState, GhApi } from './types';

type AccountTreeItem = vscode.TreeItem & { account?: Account };

export function createAccountTreeProvider(
  vscodeApi: typeof vscode,
  gh: GhApi,
  state: ExtensionState,
  changes: vscode.EventEmitter<void>
): vscode.TreeDataProvider<AccountTreeItem> {
  return {
    onDidChangeTreeData: changes.event,
    getTreeItem: (item: AccountTreeItem) => item,
    getChildren: () => getTreeChildren(vscodeApi, gh, state)
  };
}

function getTreeChildren(vscodeApi: typeof vscode, gh: GhApi, state: ExtensionState): AccountTreeItem[] {
  if (state.error) return [warningItem(vscodeApi, state.error)];
  if (!state.accounts.length) return [emptyAccountsItem(vscodeApi, state)];
  return state.accounts.map(account => accountTreeItem(vscodeApi, gh, state, account));
}

function warningItem(vscodeApi: typeof vscode, error: string): AccountTreeItem {
  const item = new vscodeApi.TreeItem(error) as AccountTreeItem;
  item.iconPath = new vscodeApi.ThemeIcon('warning');
  return item;
}

function emptyAccountsItem(vscodeApi: typeof vscode, state: ExtensionState): AccountTreeItem {
  const item = new vscodeApi.TreeItem(state.loading ? 'Loading accounts...' : 'Add a GitHub CLI account') as AccountTreeItem;
  if (!state.loading) item.command = { command: 'githubAccountSwitcher.add', title: 'Add Account' };
  return item;
}

function accountTreeItem(vscodeApi: typeof vscode, gh: GhApi, state: ExtensionState, account: Account): AccountTreeItem {
  const item = new vscodeApi.TreeItem(account.login || 'Unknown account') as AccountTreeItem;
  if (account.login) {
    item.contextValue = 'account';
    item.account = account;
  }
  item.description = accountDescription(account);
  item.iconPath = new vscodeApi.ThemeIcon(account.active ? 'pass-filled' : 'account');
  item.tooltip = accountTooltip(gh, state, account);
  setSwitchCommand(item, account);
  return item;
}

function accountDescription(account: Account): string {
  return [account.active ? 'Active' : '', account.state !== 'success' ? account.state : ''].filter(Boolean).join(' · ');
}

function accountTooltip(gh: GhApi, state: ExtensionState, account: Account): string {
  if (account.active && gh.hasEnvironmentOverride(state.accounts)) {
    return 'Active via an environment token; stored account switching is overridden.';
  }
  const authentication = account.state !== 'success' ? `; authentication status: ${account.state}` : '';
  return `GitHub CLI account on github.com${authentication}`;
}

function setSwitchCommand(item: AccountTreeItem, account: Account): void {
  if (account.active || !account.login) return;
  item.command = { command: 'githubAccountSwitcher.switch', title: 'Switch Account', arguments: [account] };
}
