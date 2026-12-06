import { useContext } from "react";
import { BusinessContext, type BusinessState } from "./business-context.js";

export function useBusiness(): BusinessState {
  const context = useContext(BusinessContext);
  if (!context) {
    throw new Error("useBusiness must be used within a BusinessProvider");
  }
  return context;
}