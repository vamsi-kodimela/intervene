import { DEFAULT_STATE, type CollectionsMap, type IntervenceState, type Snapshot } from '@intervene/core';
import { SESSION_KEYS, STORAGE_KEYS, type BridgeStatus, type NetworkSyncStatus } from '../shared/messages.js';

export async function readSnapshot(): Promise<Snapshot> {
  const got = await chrome.storage.local.get([STORAGE_KEYS.state, STORAGE_KEYS.collections]);
  return {
    state: (got[STORAGE_KEYS.state] as IntervenceState | undefined) ?? DEFAULT_STATE,
    collections: (got[STORAGE_KEYS.collections] as CollectionsMap | undefined) ?? {},
  };
}

export async function writeSnapshot(snapshot: Snapshot): Promise<void> {
  await chrome.storage.local.set({ [STORAGE_KEYS.state]: snapshot.state, [STORAGE_KEYS.collections]: snapshot.collections });
}

export async function writeCollections(collections: CollectionsMap): Promise<void> {
  await chrome.storage.local.set({ [STORAGE_KEYS.collections]: collections });
}

export async function readBridgeStatus(): Promise<BridgeStatus> {
  const got = await chrome.storage.session.get(SESSION_KEYS.bridgeStatus);
  return (got[SESSION_KEYS.bridgeStatus] as BridgeStatus | undefined) ?? { connected: false, at: 0 };
}

export async function writeBridgeStatus(status: BridgeStatus): Promise<void> {
  await chrome.storage.session.set({ [SESSION_KEYS.bridgeStatus]: status });
}

export async function writeNetworkSync(status: NetworkSyncStatus): Promise<void> {
  await chrome.storage.session.set({ [SESSION_KEYS.networkSync]: status });
}

export async function readNetworkSync(): Promise<NetworkSyncStatus> {
  const got = await chrome.storage.session.get(SESSION_KEYS.networkSync);
  return (got[SESSION_KEYS.networkSync] as NetworkSyncStatus | undefined) ?? { applied: [], errors: {} };
}
