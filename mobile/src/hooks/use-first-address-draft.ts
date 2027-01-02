import { create } from 'zustand';

import type { AddressDetails } from '@/models/postal-code';

type DraftState = {
  address: AddressDetails | null;
  setAddress: (address: AddressDetails | null) => void;
};

export const useFirstAddressDraft = create<DraftState>((set) => ({
  address: null,
  setAddress: (address) => set({ address }),
}));
