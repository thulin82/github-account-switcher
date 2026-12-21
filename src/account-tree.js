'use strict';

function createAccountTreeProvider(vscode, gh, state, changes) {
  return {
    onDidChangeTreeData: changes.event,
    getTreeItem: item => item,
    getChildren: () => getTreeChildren(vscode, gh, state)
  };
}

function getTreeChildren(vscode, gh, state) {
  if (state.error) return [warningItem(vscode, state.error)];
  if (!state.accounts.length) return [emptyAccountsItem(vscode, state)];
  return state.accounts.map(account => accountTreeItem(vscode, gh, state, account));
}

function warningItem(vscode, error) {
  const item = new vscode.TreeItem(error);
  item.iconPath = new vscode.ThemeIcon('warning');
  return item;
}

function emptyAccountsItem(vscode, state) {
  const item = new vscode.TreeItem(state.loading ? 'Loading accounts...' : 'Add a GitHub CLI account');
  if (!state.loading) item.command = { command: 'githubAccountSwitcher.add', title: 'Add Account' };
  return item;
}

function accountTreeItem(vscode, gh, state, account) {
  const item = new vscode.TreeItem(account.login || 'Unknown account');
  if (account.login) {
    item.contextValue = 'account';
    item.account = account;
  }
  item.description = accountDescription(account);
  item.iconPath = new vscode.ThemeIcon(account.active ? 'pass-filled' : 'account');
  item.tooltip = accountTooltip(gh, state, account);
  setSwitchCommand(item, account);
  return item;
}

function accountDescription(account) {
  return [account.active ? 'Active' : '', account.state !== 'success' ? account.state : ''].filter(Boolean).join(' · ');
}

function accountTooltip(gh, state, account) {
  if (account.active && gh.hasEnvironmentOverride(state.accounts)) {
    return 'Active via an environment token; stored account switching is overridden.';
  }
  const authentication = account.state !== 'success' ? `; authentication status: ${account.state}` : '';
  return `GitHub CLI account on github.com${authentication}`;
}

function setSwitchCommand(item, account) {
  if (account.active || !account.login) return;
  item.command = { command: 'githubAccountSwitcher.switch', title: 'Switch Account', arguments: [account] };
}

module.exports = { createAccountTreeProvider };
