import * as vscode from 'vscode';
import * as gh from './gh';
import { createAccountTreeProvider } from './account-tree';
import { addAccount } from './account-add';
import { removeAccount } from './account-remove';
import { createRefresher } from './refresh';
import { pickAccount, selectAccount } from './account-selection';
import { renderStatus } from './status';
import type { Actions, ExtensionState } from './types';

export function activate(context: vscode.ExtensionContext): void {
  const changes = new vscode.EventEmitter<void>();
  const status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
  status.command = 'githubAccountSwitcher.select';
  status.name = 'GitHub CLI account';
  const state: ExtensionState = { accounts: [], error: undefined, loading: false };
  const render = () => renderStatus({ gh, state, status, changes });
  const refresh = createRefresher(gh, state, changes, render);
  const actions: Actions = { vscode, gh, state, refresh };
  const provider = createAccountTreeProvider(vscode, gh, state, changes);

  context.subscriptions.push(
    changes, status,
    vscode.window.registerTreeDataProvider('githubAccountSwitcher.accounts', provider),
    vscode.commands.registerCommand('githubAccountSwitcher.select', () => pickAccount(actions, addAccount)),
    vscode.commands.registerCommand('githubAccountSwitcher.switch', (account: {login: string}) => selectAccount(account as Actions['state']['accounts'][number], actions)),
    vscode.commands.registerCommand('githubAccountSwitcher.add', () => addAccount(actions)),
    vscode.commands.registerCommand('githubAccountSwitcher.remove', item => removeAccount(item, actions)),
    vscode.commands.registerCommand('githubAccountSwitcher.refresh', refresh),
    vscode.window.onDidChangeWindowState((event: vscode.WindowState) => { if (event.focused) void refresh(); }),
    { dispose: () => clearInterval(timer) }
  );
  const timer = setInterval(() => void refresh(), 60000);
  render();
  void refresh();
}
