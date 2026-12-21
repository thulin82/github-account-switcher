import Module from 'node:module';
import type { TestContext } from 'node:test';
import type { Account, GhApi } from '../src/types';

interface HarnessState {
  accounts: Account[];
  accepted: boolean;
  added: string[];
  messages: string[];
  onRemoveConfirm?: () => void;
  refreshes: number;
  removeAccepted: boolean;
  removeFailure: boolean;
  removed: string[];
  requests: unknown[][];
  switched: string[];
  tokenSource: string;
}

interface Harness {
  commands: Map<string, (...args: unknown[]) => unknown>;
  getProvider: () => AccountProvider;
  messages: string[];
  state: HarnessState;
  status: StatusBarMock;
}

interface StatusBarMock {
  text?: string;
  tooltip?: string;
  show(): void;
  dispose(): void;
}

interface AccountItem {
  label: string;
  account?: Account;
  contextValue?: string;
  description?: string;
  iconPath?: unknown;
  tooltip?: string;
  command?: unknown;
}

interface AccountProvider {
  getChildren(): AccountItem[];
}

export function createHarness(t: TestContext): Harness {
  const state = {
    accounts: [
      { login: 'alice', active: true, state: 'success', tokenSource: 'keyring' },
      { login: 'bob', active: false, state: 'success', tokenSource: 'keyring' }
    ],
    accepted: true,
    added: [],
    messages: [],
    onRemoveConfirm: undefined,
    refreshes: 0,
    removeAccepted: false,
    removeFailure: false,
    removed: [],
    requests: [],
    switched: [],
    tokenSource: 'keyring'
  };
  const commands = new Map<string, (...args: unknown[]) => unknown>();
  const status = { show() {}, dispose() {} };
  const { vscode, getProvider } = createVscode(state, commands, status);
  const cleanup = installExtension(vscode, state);
  t.after(() => cleanup());
  return { commands, getProvider, messages: state.messages, state, status };
}

function createVscode(
  state: HarnessState,
  commands: Map<string, (...args: unknown[]) => unknown>,
  status: StatusBarMock
) {
  let provider: AccountProvider;
  const disposable = { dispose() {} };
  const vscode = {
    EventEmitter: class { event: () => void = () => {}; fire() {} dispose() {} },
    ThemeIcon: class { id: string; constructor(id: string) { this.id = id; } },
    TreeItem: class { label: string; constructor(label: string) { this.label = label; } },
    StatusBarAlignment: { Left: 1 },
    authentication: {
      getSession: async (...args) => {
        state.requests.push(args);
        return { accessToken: 'test-credential', account: { label: 'charlie' } };
      }
    },
    commands: { registerCommand(name, handler) { commands.set(name, handler); return disposable; } },
    window: createWindow(state, status, disposable, value => { provider = value; })
  };
  return { vscode, getProvider: () => provider };
}

function createWindow(
  state: HarnessState,
  status: StatusBarMock,
  disposable: {dispose(): void},
  setProvider: (provider: AccountProvider) => void
) {
  return {
    createStatusBarItem: () => status,
    registerTreeDataProvider(id: string, provider: AccountProvider) { setProvider(provider); return disposable; },
    onDidChangeWindowState: () => disposable,
    showErrorMessage: message => { state.messages.push(message); },
    showWarningMessage: async (message, options) => {
      state.messages.push(message);
      if (options && state.onRemoveConfirm) state.onRemoveConfirm();
      return options && state.removeAccepted ? 'Remove' : undefined;
    },
    showInformationMessage: async (message, options) => {
      state.messages.push(message);
      return options && state.accepted ? 'Continue' : undefined;
    }
  };
}

function installExtension(vscode: object, state: HarnessState): () => void {
  const ghPath = require.resolve('../src/gh');
  const originalGh = require.cache[ghPath];
  const actualGh = require('../src/gh') as GhApi;
  require.cache[ghPath].exports = createGhMock(actualGh, state);
  const loader = Module as unknown as {
    _load(request: string, parent: unknown, isMain: boolean): unknown;
  };
  const originalLoad = loader._load;
  loader._load = function(request: string, parent: unknown, isMain: boolean) {
    return request === 'vscode' ? vscode : originalLoad.call(this, request, parent, isMain);
  };
  const extensionPath = require.resolve('../src/extension');
  delete require.cache[extensionPath];
  const extension = require(extensionPath) as {activate(context: {subscriptions: unknown[]}): void};
  loader._load = originalLoad;
  const context: {subscriptions: unknown[]} = { subscriptions: [] };
  extension.activate(context);
  return () => {
    for (const subscription of context.subscriptions) {
      disposeSubscription(subscription);
    }
    delete require.cache[extensionPath];
    if (originalGh) require.cache[ghPath] = originalGh;
    else delete require.cache[ghPath];
    loader._load = originalLoad;
  };
}

function disposeSubscription(subscription: unknown): void {
  if (!subscription) return;
  if (typeof subscription !== 'object') return;
  if (!('dispose' in subscription)) return;
  (subscription as {dispose(): void}).dispose();
}

function createGhMock(actualGh: GhApi, state: HarnessState): GhApi {
  return {
    ...actualGh,
    getAccounts: async () => {
      state.refreshes++;
      return state.accounts.map(account => ({ ...account }));
    },
    addAccount: async token => {
      state.added.push(token);
      state.accounts.push({ login: 'charlie', active: false, state: 'success', tokenSource: state.tokenSource });
    },
    switchAccount: async login => {
      state.switched.push(login);
      state.accounts = state.accounts.map(account => ({ ...account, active: account.login === login }));
    },
    removeAccount: async login => removeFromMock(state, login)
  };
}

function removeFromMock(state: HarnessState, login: string): void {
  state.removed.push(login);
  if (state.removeFailure) throw new Error('logout failed');
  const account = state.accounts.find(account => account.login === login);
  if (!account) return;
  const active = account.active;
  state.accounts = state.accounts.filter(account => account.login !== login);
  if (active && state.accounts.length) state.accounts[0].active = true;
}
