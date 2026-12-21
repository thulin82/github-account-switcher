import type * as vscode from 'vscode';

export interface Account {
  login: string;
  active: boolean;
  state: string;
  tokenSource: string;
}

export interface ExtensionState {
  accounts: Account[];
  error?: string;
  loading: boolean;
  switching?: boolean;
}

export type Refresh = (force?: boolean) => Promise<void>;

export interface GhApi {
  addAccount(token: string): Promise<void>;
  getAccounts(): Promise<Account[]>;
  hasEnvironmentOverride(accounts: Account[]): boolean;
  parseStatus(output: string): Account[];
  removeAccount(login: string): Promise<void>;
  switchAccount(login: string): Promise<void>;
}

export interface Actions {
  vscode: typeof vscode;
  gh: GhApi;
  state: ExtensionState;
  refresh: Refresh;
}
