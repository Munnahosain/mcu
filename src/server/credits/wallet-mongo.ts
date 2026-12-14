import { CreditWallet } from '@/server/models/CreditWallet';
import type { Wallet } from './wallet-logic';
import type { WalletStore } from './wallet-store';

export const mongoWalletStore: WalletStore = {
  async load(userId) {
    const row = await CreditWallet.findOne({ userId }).lean() as { data: Wallet; version: number } | null;
    return row ? { wallet: row.data, version: row.version } : null;
  },
  async insert(wallet) {
    try {
      await CreditWallet.create({ userId: wallet.userId, version: 1, data: wallet });
      return true;
    } catch (error) {
      if ((error as { code?: number }).code === 11000) return false;
      throw error;
    }
  },
  async save(wallet, expectedVersion) {
    const result = await CreditWallet.updateOne(
      { userId: wallet.userId, version: expectedVersion },
      { $set: { data: wallet, version: expectedVersion + 1 } },
    );
    return result.modifiedCount === 1;
  },
};
