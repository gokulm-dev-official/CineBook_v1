
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import api from "@/lib/axios";
import { useAdminAuth } from "@/context/AdminAuthContext";

export default function AdminLoginPage() {
  const router = useRouter();
  const { refreshAdminUser } = useAdminAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (loading) return;

    try {
      setLoading(true);
      setError("");

      await api.post("/auth/admin-login", {
        email,
        password,
      });

      await refreshAdminUser();
      router.replace("/admin");
    } catch (err: any) {
      setError(
        err.response?.data?.message ||
          "Admin login failed. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#faf9f6] px-5">
      <div className="w-full max-w-md rounded-2xl border border-[#e8dfcf] bg-white p-8 shadow-sm">

        <p className="text-center text-sm font-semibold uppercase tracking-[3px] text-[#b38b36]">
          CineBook Management
        </p>

        <h1 className="mt-4 text-center text-3xl font-bold text-black">
          Admin Login
        </h1>

        <p className="mt-2 text-center text-sm text-gray-500">
          Sign in to access the theatre dashboard.
        </p>

        <form onSubmit={handleLogin} className="mt-8 space-y-5">

          {/* ADMIN EMAIL */}
          <div>
            <label className="mb-2 block text-sm font-semibold text-gray-700">
              Admin Email
            </label>

            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="username"
              placeholder="Enter admin email"
              disabled={loading}
              className="w-full rounded-lg border border-gray-300 bg-white px-4 py-3 text-black placeholder:text-gray-400 outline-none transition focus:border-[#b38b36] focus:ring-2 focus:ring-[#b38b36]/10 disabled:bg-gray-100"
            />
          </div>

          {/* PASSWORD */}
          <div>
            <label className="mb-2 block text-sm font-semibold text-gray-700">
              Password
            </label>

            <div className="relative w-full">

              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="current-password"
                placeholder="Enter password"
                disabled={loading}
                className="block w-full rounded-lg border border-gray-300 bg-white px-4 py-3 pr-14 text-black placeholder:text-gray-400 outline-none transition focus:border-[#b38b36] focus:ring-2 focus:ring-[#b38b36]/10 disabled:bg-gray-100"
              />

              <button
                type="button"
                onClick={() => setShowPassword((current) => !current)}
                disabled={loading}
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
                className="absolute right-0 top-0 z-20 flex h-full w-12 cursor-pointer items-center justify-center rounded-r-lg text-gray-500 transition hover:bg-[#faf9f6] hover:text-[#b38b36] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#b38b36]"
              >
                {showPassword ? (
                  <EyeOff
                    size={21}
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                ) : (
                  <Eye
                    size={21}
                    strokeWidth={2}
                    aria-hidden="true"
                  />
                )}
              </button>

            </div>
          </div>

          {/* ERROR */}
          {error && (
            <p className="rounded-lg bg-red-50 p-3 text-sm text-red-600">
              {error}
            </p>
          )}

          {/* LOGIN BUTTON */}
          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-black py-3 font-semibold text-white transition hover:bg-[#b38b36] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? "Signing in..." : "Sign In as Admin"}
          </button>

        </form>

        {/* BACK TO HOME */}
        <button
          type="button"
          onClick={() => router.push("/")}
          className="mt-5 w-full text-center text-sm text-gray-500 hover:text-black"
        >
          ← Back to Home
        </button>

      </div>
    </main>
  );
}
