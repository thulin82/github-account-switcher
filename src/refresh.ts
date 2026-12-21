import type * as vscode from 'vscode';
import type { ExtensionState, GhApi, Refresh } from './types';

export function createRefresher(
  gh: GhApi,
  state: ExtensionState,
  changes: vscode.EventEmitter<void>,
  render: () => void
): Refresh {
  let refreshPromise: Promise<void> | undefined;
  return async function refresh(force = false): Promise<void> {
    if (refreshPromise) {
      await refreshPromise;
      if (!force) return;
    }
    state.loading = true;
    changes.fire();
    refreshPromise = (async () => {
      try {
        state.accounts = await gh.getAccounts();
        state.error = undefined;
      } catch (error) {
        state.error = error instanceof Error ? error.message : String(error);
      } finally {
        state.loading = false;
        refreshPromise = undefined;
        render();
      }
    })();
    return refreshPromise;
  };
}
