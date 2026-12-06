import { createContext } from "react";

export interface AuthUser {
  id: string;
  username: string;
  name: string;
  role: "ADMIN" | "TEACHER" | "STUDENT";
  schoolId: string;
  status: string;
  school: { name: string; slug: string };
}

export interface AuthState {
  user: AuthUser | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<AuthUser>;
  logout: () => void;
  refresh: () => Promise<void>;
}

export const AuthContext = createContext<AuthState | null>(null);