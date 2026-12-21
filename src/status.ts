import type * as vscode from 'vscode';
import type { ExtensionState, GhApi } from './types';

export interface StatusRenderOptions {
  gh: GhApi;
  state: ExtensionState;
  status: vscode.StatusBarItem;
  changes: vscode.EventEmitter<void>;
}

export function renderStatus({ gh, state, status, changes }: StatusRenderOptions): void {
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
