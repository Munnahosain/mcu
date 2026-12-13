/**
 * Safe concurrent updates of one wallet without database transactions: every save names the version
 * it was based on, and a save that lost the race is redone on the fresh copy.
 */
import type { CreditEvent, Wallet } from './wallet-logic.ts';

export interface StoredWallet {
  wallet: Wallet;
  version: number;
}

export interface WalletStore {
  load(userId: string): Promise<StoredWallet | null>;
  /** Returns false if a wallet for this user already exists. */
  insert(wallet: Wallet): Promise<boolean>;
  /** Returns false if the stored version is no longer `expectedVersion`. */
  save(wallet: Wallet, expectedVersion: number): Promise<boolean>;
}

export class MemoryWalletStore implements WalletStore {
  private rows = new Map<string, { json: string; version: number }>();

  async load(userId: string) {
    const row = this.rows.get(userId);
    return row ? { wallet: JSON.parse(row.json) as Wallet, version: row.version } : null;
  }

  async insert(wallet: Wallet) {
    if (this.rows.has(wallet.userId)) return false;
    this.rows.set(wallet.userId, { json: JSON.stringify(wallet), version: 1 });
    return true;
  }

  async save(wallet: Wallet, expectedVersion: number) {
    const row = this.rows.get(wallet.userId);
    if (!row || row.version !== expectedVersion) return false;
    this.rows.set(wallet.userId, { json: JSON.stringify(wallet), version: expectedVersion + 1 });
    return true;
  }
}

const queues = new Map<string, Promise<unknown>>();

/** Requests for one user inside one server instance run in turn, which keeps save conflicts rare. */
function inTurn<T>(userId: string, job: () => Promise<T>): Promise<T> {
  const next = (queues.get(userId) ?? Promise.resolve()).then(job, job);
  const tail = next.catch(() => undefined);
  queues.set(userId, tail);
  void tail.then(() => {
    if (queues.get(userId) === tail) queues.delete(userId);
  });
  return next;
}

export async function updateWallet<T>(
  store: WalletStore,
  userId: string,
  create: () => Promise<Wallet>,
  change: (wallet: Wallet) => { result: T; events: CreditEvent[] },
  { queue = true }: { queue?: boolean } = {},
): Promise<{ wallet: Wallet; result: T; events: CreditEvent[] }> {
  const run = async () => {
    for (let attempt = 0; attempt < 80; attempt++) {
      const stored = await store.load(userId);
      if (!stored) {
        await store.insert(await create());
        continue;
      }
      const before = JSON.stringify(stored.wallet);
      const { result, events } = change(stored.wallet);
      if (JSON.stringify(stored.wallet) === before || (await store.save(stored.wallet, stored.version))) {
        return { wallet: stored.wallet, result, events };
      }
      await new Promise((resolve) => setTimeout(resolve, Math.random() * Math.min(50, 2 + attempt * 2)));
    }
    throw new Error('Your credit balance is busy. Please try again.');
  };
  return queue ? inTurn(userId, run) : run();
}
