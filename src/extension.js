'use strict';

const vscode = require('vscode');
const gh = require('./gh');
const { createAccountTreeProvider } = require('./account-tree');
const { addAccount } = require('./account-add');
const { removeAccount } = require('./account-remove');
const { createRefresher } = require('./refresh');
const { pickAccount, selectAccount } = require('./account-selection');
const { renderStatus } = require('./status');

function activate(context) {
  const changes = new vscode.EventEmitter();
  const status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
  status.command = 'githubAccountSwitcher.select';
  status.name = 'GitHub CLI account';
  const state = { accounts: [], error: undefined, loading: false };
  const render = () => renderStatus({ gh, state, status, changes });
  const refresh = createRefresher(gh, state, changes, render);
  const actions = { vscode, gh, state, refresh };
  const provider = createAccountTreeProvider(vscode, gh, state, changes);

  context.subscriptions.push(
    changes, status,
    vscode.window.registerTreeDataProvider('githubAccountSwitcher.accounts', provider),
    vscode.commands.registerCommand('githubAccountSwitcher.select', () => pickAccount(actions, addAccount)),
    vscode.commands.registerCommand('githubAccountSwitcher.switch', account => selectAccount(account, actions)),
    vscode.commands.registerCommand('githubAccountSwitcher.add', () => addAccount(actions)),
    vscode.commands.registerCommand('githubAccountSwitcher.remove', item => removeAccount(item, actions)),
    vscode.commands.registerCommand('githubAccountSwitcher.refresh', refresh),
    vscode.window.onDidChangeWindowState(event => { if (event.focused) void refresh(); }),
    { dispose: () => clearInterval(timer) }
  );
  const timer = setInterval(() => void refresh(), 60000);
  render();
  void refresh();
}

module.exports = { activate };
