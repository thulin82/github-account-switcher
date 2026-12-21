'use strict';

const vscode = require('vscode');
const gh = require('./gh');

function activate(context) {
  const changes = new vscode.EventEmitter();
  const status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
  status.command = 'githubAccountSwitcher.select';
  status.name = 'GitHub CLI account';
  const state = { accounts: [], error: undefined, loading: false };
  let refreshPromise;
  let switching = false;

  function render() {
    const active = state.accounts.find(account => account.active);
    if (state.error) {
      status.text = '$(warning) GitHub CLI';
      status.tooltip = state.error;
    } else if (active) {
      status.text = `$(${active.state === 'success' ? 'github' : 'warning'}) ${active.login || 'Unknown account'}`;
      const problem = active.state !== 'success' ? `\nAuthentication status: ${active.state}` : '';
      const override = gh.hasEnvironmentOverride(state.accounts) ? '\nAn environment token overrides the stored account.' : '';
      status.tooltip = `GitHub CLI on github.com${problem}${override}\nClick to switch accounts.`;
    } else {
      status.text = '$(github) Sign in to gh';
      status.tooltip = 'No GitHub CLI account on github.com. Click to add one.';
    }
    status.show();
    changes.fire();
  }

  async function refresh() {
    if (refreshPromise) return refreshPromise;
    state.loading = true;
    changes.fire();
    refreshPromise = (async () => {
      try {
        state.accounts = await gh.getAccounts();
        state.error = undefined;
      } catch (error) {
        state.error = error.message;
      } finally {
        state.loading = false;
        refreshPromise = undefined;
        render();
      }
    })();
    return refreshPromise;
  }

  async function selectAccount(account) {
    if (switching) return;
    switching = true;
    try {
      await refresh();
      if (state.error) {
        void vscode.window.showErrorMessage(state.error);
        return;
      }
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
      if (refreshPromise) await refreshPromise;
      await refresh();
      if (state.error) {
        void vscode.window.showWarningMessage(`The switch command completed, but the account could not be verified: ${state.error}`);
      } else {
        const active = state.accounts.find(item => item.active);
        if (!active || active.login.toLowerCase() !== current.login.toLowerCase()) {
          void vscode.window.showWarningMessage('The switch command completed, but the selected account is not reported as active.');
        }
      }
    } catch (error) {
      void vscode.window.showErrorMessage(error.message);
      await refresh();
    } finally {
      switching = false;
    }
  }

  const provider = {
    onDidChangeTreeData: changes.event,
    getTreeItem: item => item,
    getChildren: () => {
      if (state.error) {
        const item = new vscode.TreeItem(state.error);
        item.iconPath = new vscode.ThemeIcon('warning');
        return [item];
      }
      if (!state.accounts.length) {
        const item = new vscode.TreeItem(state.loading ? 'Loading accounts...' : 'Add a GitHub CLI account');
        if (!state.loading) item.command = { command: 'githubAccountSwitcher.add', title: 'Add Account' };
        return [item];
      }
      return state.accounts.map(account => {
        const item = new vscode.TreeItem(account.login || 'Unknown account');
          if (account.login) {
            item.contextValue = 'account';
            item.account = account;
          }
        item.description = [account.active ? 'Active' : '', account.state !== 'success' ? account.state : ''].filter(Boolean).join(' · ');
        item.iconPath = new vscode.ThemeIcon(account.active ? 'pass-filled' : 'account');
        item.tooltip = account.active && gh.hasEnvironmentOverride(state.accounts)
          ? 'Active via an environment token; stored account switching is overridden.'
          : `GitHub CLI account on github.com${account.state !== 'success' ? `; authentication status: ${account.state}` : ''}`;
        if (!account.active && account.login) {
          item.command = { command: 'githubAccountSwitcher.switch', title: 'Switch Account', arguments: [account] };
        }
        return item;
      });
    }
  };

  async function pickAccount() {
    await refresh();
    if (state.error) {
      void vscode.window.showErrorMessage(state.error);
      return;
    }
    const picks = state.accounts.map(account => ({
      label: account.login || 'Unknown account',
      description: [account.active ? 'Active' : '', account.state !== 'success' ? account.state : ''].filter(Boolean).join(' · '),
      account
    }));
    picks.push({ label: '$(add) Add account...', description: '', account: undefined });
    const selection = await vscode.window.showQuickPick(picks, { title: 'GitHub CLI accounts on github.com' });
    if (!selection) return;
    if (selection.account) await selectAccount(selection.account);
    else await addAccount();
  }

  async function addAccount() {
    if (switching) return;
    switching = true;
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
      let session;
      try {
        session = await vscode.authentication.getSession('github', ['repo', 'read:org', 'gist'], { forceNewSession: true });
      } catch {
        void vscode.window.showWarningMessage('GitHub sign-in was cancelled or failed. Check the VS Code sign-in prompts and try again.');
        return;
      }
      await gh.addAccount(session.accessToken);
      if (refreshPromise) await refreshPromise;
      await refresh();
      if (state.error) {
        void vscode.window.showWarningMessage(`The account was saved, but could not be verified: ${state.error}`);
      } else {
        const account = state.accounts.find(item => item.login.toLowerCase() === session.account.label.toLowerCase());
        if (!account) void vscode.window.showWarningMessage('The account was saved, but it does not appear in the GitHub CLI account list.');
        else if (/[/\\]hosts\.ya?ml$/i.test(account.tokenSource)) {
          void vscode.window.showWarningMessage(`Added ${account.login}, but GitHub CLI reports that its credential is stored in a configuration file rather than the system credential store.`);
        } else void vscode.window.showInformationMessage(`Added ${account.login} to GitHub CLI.`);
      }
    } catch (error) {
      void vscode.window.showErrorMessage(`Could not add the account. ${error.message}`);
    } finally {
      switching = false;
    }
  }

  async function removeAccount(item) {
    if (switching || !item || !item.account || !item.account.login) return;
    switching = true;
    try {
      await refresh();
      if (state.error) {
        void vscode.window.showErrorMessage(state.error);
        return;
      }
      if (gh.hasEnvironmentOverride(state.accounts)) {
        void vscode.window.showWarningMessage('GH_TOKEN or GITHUB_TOKEN overrides GitHub CLI authentication. Remove it from the VS Code environment and restart VS Code before removing an account.');
        return;
      }
      const current = state.accounts.find(account => account.login === item.account.login);
      if (!current) {
        void vscode.window.showWarningMessage('That account is no longer available. Refresh and try again.');
        return;
      }
      const activeNotice = current.active
        ? ' This is the active account; GitHub CLI may select another saved account.'
        : '';
      const choice = await vscode.window.showWarningMessage(
        `Remove ${current.login} from GitHub CLI on github.com?${activeNotice} This removes local authentication only; it does not revoke the token or sign out of VS Code.`,
        { modal: true },
        'Remove'
      );
      if (choice !== 'Remove') return;
      await refresh();
      if (state.error) {
        void vscode.window.showErrorMessage(state.error);
        return;
      }
      const confirmed = state.accounts.find(account => account.login === current.login);
      if (gh.hasEnvironmentOverride(state.accounts) || !confirmed || confirmed.active !== current.active) {
        void vscode.window.showWarningMessage('GitHub CLI accounts changed. Review the account list and try again.');
        return;
      }
      try {
        await gh.removeAccount(confirmed.login);
      } catch (error) {
        void vscode.window.showErrorMessage(`Could not remove ${confirmed.login} from GitHub CLI. ${error.message}`);
      } finally {
        if (refreshPromise) await refreshPromise;
        await refresh();
      }
      if (state.error) {
        void vscode.window.showWarningMessage(`The account list could not be refreshed: ${state.error}`);
      }
    } finally {
      switching = false;
    }
  }

  context.subscriptions.push(
    changes, status,
    vscode.window.registerTreeDataProvider('githubAccountSwitcher.accounts', provider),
    vscode.commands.registerCommand('githubAccountSwitcher.select', pickAccount),
    vscode.commands.registerCommand('githubAccountSwitcher.switch', selectAccount),
    vscode.commands.registerCommand('githubAccountSwitcher.add', addAccount),
    vscode.commands.registerCommand('githubAccountSwitcher.remove', removeAccount),
    vscode.commands.registerCommand('githubAccountSwitcher.refresh', refresh),
    vscode.window.onDidChangeWindowState(event => { if (event.focused) void refresh(); }),
    { dispose: () => clearInterval(timer) }
  );
  const timer = setInterval(() => void refresh(), 60000);
  render();
  void refresh();
}

module.exports = { activate };
