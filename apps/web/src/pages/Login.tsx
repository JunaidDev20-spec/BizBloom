import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../lib/useAuth.ts";
import { Button, Input, Card } from "../components/ui.tsx";

export default function Login() {
  const { login, user } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (user) {
      navigate(user.role === "ADMIN" ? "/admin" : user.role === "TEACHER" ? "/teacher" : "/student");
    }
  }, [user, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const u = await login(username, password);
      navigate(u.role === "ADMIN" ? "/admin" : u.role === "TEACHER" ? "/teacher" : "/student");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setLoading(false);
    }
  };

  const isDev = import.meta.env.DEV;

  return (
    <div className="flex min-h-screen items-center justify-center bg-bg px-4 py-12">
      <div className="w-full max-w-md">
        <div className="text-center mb-10">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-600 text-white text-3xl font-bold shadow-sm">
            Y
          </div>
          <h1 className="mt-6 text-page-title tracking-tight text-text-primary">YouthBiz</h1>
          <p className="mt-1.5 text-secondary">School Entrepreneurship Platform</p>
        </div>

        <Card className="glass-strong rounded-2xl p-6 md:p-8">
          <h2 className="mb-6 text-lg font-semibold text-text-primary">Sign in</h2>

          <form onSubmit={handleSubmit} className="space-y-5">
            <Input
              label="Username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Enter your username"
              autoFocus
              required
            />
            <Input
              label="Password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              required
            />

            {error && (
              <div className="rounded-lg bg-danger-50 border border-danger-200 px-4 py-3 text-sm text-danger-700" role="alert">
                {error}
              </div>
            )}

            <Button type="submit" disabled={loading} className="w-full">
              {loading ? "Signing in…" : "Sign in"}
            </Button>
          </form>

          {isDev && (
            <div className="mt-8 border-t border-border-light pt-6">
              <p className="text-[11px] text-text-muted">
                <strong className="text-text-secondary">Demo:</strong> admin / admin123, teacher / teacher123 or student1 / student123
              </p>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
