import {
  useState,
  useEffect,
  useCallback,
  type ReactNode,
} from "react";
import { api } from "./api.js";
import { useAuth } from "./useAuth.js";
import { BusinessContext, type StudentBusiness } from "./business-context.js";

const STORAGE_KEY = "youthbiz_selected_business";

export function BusinessProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [businesses, setBusinesses] = useState<StudentBusiness[]>([]);
  const [selectedBusinessId, setSelectedBusinessId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    if (!user || user.role !== "STUDENT") {
      setBusinesses([]);
      setSelectedBusinessId(null);
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const list = await api.get<StudentBusiness[]>("/api/businesses");
      setBusinesses(list);
      setSelectedBusinessId((previous) => {
        const stored = previous ?? localStorage.getItem(STORAGE_KEY);
        if (stored && list.some((business) => business.id === stored)) return stored;
        const approved = list.find((business) => business.status === "APPROVED");
        return approved?.id ?? list[0]?.id ?? null;
      });
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load businesses");
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    const timer = setTimeout(() => { void refresh(); }, 0);
    return () => clearTimeout(timer);
  }, [refresh]);

  useEffect(() => {
    if (selectedBusinessId) localStorage.setItem(STORAGE_KEY, selectedBusinessId);
    else localStorage.removeItem(STORAGE_KEY);
  }, [selectedBusinessId]);

  const selectBusiness = useCallback((id: string) => {
    if (businesses.some((business) => business.id === id)) {
      setSelectedBusinessId(id);
    }
  }, [businesses]);

  const selectedBusiness = businesses.find((business) => business.id === selectedBusinessId) ?? null;

  return (
    <BusinessContext.Provider
      value={{
        businesses,
        selectedBusinessId,
        selectedBusiness,
        selectBusiness,
        refresh,
        loading,
        error,
      }}
    >
      {children}
    </BusinessContext.Provider>
  );
}