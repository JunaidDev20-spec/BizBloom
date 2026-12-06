import { createContext } from "react";

export interface StudentBusiness {
  id: string;
  name: string;
  status: string;
  team: { name: string; cohort: { name: string } };
}

export interface BusinessState {
  businesses: StudentBusiness[];
  selectedBusinessId: string | null;
  selectedBusiness: StudentBusiness | null;
  selectBusiness: (id: string) => void;
  refresh: () => Promise<void>;
  loading: boolean;
  error: string;
}

export const BusinessContext = createContext<BusinessState | null>(null);