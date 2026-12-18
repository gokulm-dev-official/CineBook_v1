
"use client";

import { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import api from "@/lib/axios";
import { useAuth } from "@/context/AuthContext";

function LoginForm() {
  const router = useRouter();
  const { refreshUser } = useAuth();
  const searchParams = useSearchParams();

  const redirect = searchParams.get("redirect");
  const registered = searchParams.get("registered") === "true";
  const loginMode = searchParams.get("mode");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [remainingAttempts, setRemainingAttempts] = useState(5);
  const [lockSeconds, setLockSeconds] = useState(0);

  // OTP states
  const [otpMode, setOtpMode] = useState(false);
  const [otp, setOtp] = useState("");
  const [otpLoading, setOtpLoading] = useState(false);
  const [otpError, setOtpError] = useState("");
  const [otpMessage, setOtpMessage] = useState("");
  const [otpSeconds, setOtpSeconds] = useState(0);
  const [resendSeconds, setResendSeconds] = useState(0);

  // Restore previously entered email.
  useEffect(() => {
    const savedEmail = localStorage.getItem("cinebook_login_email");

    if (savedEmail) {
      setEmail(savedEmail);
    }
  }, []);

  // Reset OTP screen when normal password login is requested.
  useEffect(() => {
    if (loginMode === "password" || registered) {
      setOtpMode(false);
      setOtp("");
      setOtpError("");
      setOtpMessage("");
      setOtpSeconds(0);
      setResendSeconds(0);
    }
  }, [loginMode, registered]);

  // Password lock countdown.
  useEffect(() => {
    if (lockSeconds <= 0) return;

    const timer = setInterval(() => {
      setLockSeconds((previous) => {
        if (previous <= 1) {
          clearInterval(timer);
          return 0;
        }

        return previous - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [lockSeconds > 0]);

  // Reset password attempts after lock expires.
  useEffect(() => {
    if (lockSeconds === 0) {
      setError("");
      setRemainingAttempts(5);
    }
  }, [lockSeconds]);

  // OTP expiry countdown.
  useEffect(() => {
    if (otpSeconds <= 0) return;

    const timer = setInterval(() => {
      setOtpSeconds((previous) => Math.max(0, previous - 1));
    }, 1000);

    return () => clearInterval(timer);
  }, [otpSeconds > 0]);

  // OTP resend countdown.
  useEffect(() => {
    if (resendSeconds <= 0) return;

    const timer = setInterval(() => {
      setResendSeconds((previous) => Math.max(0, previous - 1));
    }, 1000);

    return () => clearInterval(timer);
  }, [resendSeconds > 0]);

  const formatTime = (seconds: number) => {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;

    return `${String(minutes).padStart(2, "0")}:${String(
      remainingSeconds
    ).padStart(2, "0")}`;
  };

  const isLocked = lockSeconds > 0;

  // Save email locally.
  const handleEmailChange = (value: string) => {
    setEmail(value);

    if (value.trim()) {
      localStorage.setItem("cinebook_login_email", value.trim());
    } else {
      localStorage.removeItem("cinebook_login_email");
    }
  };

  // Password login.
  const handleLogin = async (
    e: React.FormEvent<HTMLFormElement>
  ) => {
    e.preventDefault();

    if (isLocked || loading) return;

    setError("");

    try {
      setLoading(true);

      const response = await api.post("/auth/login", {
        email,
        password,
      });

      if (response.data.success) {
        localStorage.setItem("cinebook_login_email", email.trim());

        setRemainingAttempts(5);
        setLockSeconds(0);
        setError("");

        await refreshUser();
        router.push(redirect || "/");
      }
    } catch (error: any) {
      const data = error.response?.data;

      if (data?.locked) {
        setLockSeconds(data.retryAfterSeconds || 60);
        setRemainingAttempts(0);
        setError(
          "Too many incorrect attempts. Your account is temporarily locked."
        );
      } else if (
        typeof data?.remainingAttempts === "number"
      ) {
        setRemainingAttempts(data.remainingAttempts);
        setError(data.message || "Invalid email or password.");
      } else {
        setError(
          data?.message || "Login failed. Please check your details."
        );
      }
    } finally {
      setLoading(false);
    }
  };

  // Request OTP.
  const handleRequestOtp = async () => {
    if (otpLoading || resendSeconds > 0) return;

    const savedEmail =
      email.trim() ||
      localStorage.getItem("cinebook_login_email") ||
      "";

    if (!savedEmail) {
      setOtpError(
        "Please enter your registered email in the email field first."
      );
      return;
    }

    try {
      setOtpLoading(true);
      setOtpError("");
      setOtpMessage("");

      const response = await api.post("/auth/request-otp", {
        email: savedEmail,
      });

      if (response.data.success) {
        setEmail(savedEmail);
        localStorage.setItem("cinebook_login_email", savedEmail);

        setOtpMode(true);
        setOtp("");
        setOtpSeconds(300);
        setResendSeconds(60);

        setOtpMessage(
          response.data.message ||
            "If this account exists, a verification code has been sent to its registered email."
        );
      }
    } catch (error: any) {
      setOtpError(
        error.response?.data?.message ||
          "Unable to send OTP. Please try again."
      );
    } finally {
      setOtpLoading(false);
    }
  };

  // Verify OTP.
  const handleVerifyOtp = async (
    e: React.FormEvent<HTMLFormElement>
  ) => {
    e.preventDefault();

    if (otpLoading || !/^\d{6}$/.test(otp)) return;

    const savedEmail =
      email.trim() ||
      localStorage.getItem("cinebook_login_email") ||
      "";

    try {
      setOtpLoading(true);
      setOtpError("");

      const response = await api.post("/auth/verify-otp", {
        email: savedEmail,
        otp,
      });

      if (response.data.success) {
        await refreshUser();
        router.push(redirect || "/");
      }
    } catch (error: any) {
      setOtpError(
        error.response?.data?.message ||
          "Invalid or expired OTP. Please try again."
      );
    } finally {
      setOtpLoading(false);
    }
  };

  // Return to password login.
  const handlePasswordMode = () => {
    setOtpMode(false);
    setOtp("");
    setOtpError("");
    setOtpMessage("");
    setOtpSeconds(0);
    setResendSeconds(0);
  };

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#F8F5EF] px-5 py-12">
      <div className="w-full max-w-md">
        <Link
          href="/"
          className="mb-8 inline-block text-sm font-semibold text-gray-600 hover:text-black"
        >
          ← Back to Home
        </Link>

        <div className="rounded-3xl border border-[#EDE7DA] bg-white p-8 shadow-xl sm:p-10">
          {/* HEADER */}
          <div className="mb-8 text-center">
            <p className="text-xs font-bold uppercase tracking-[0.3em] text-[#B38A3E]">
              CineBook
            </p>

            <h1 className="mt-3 text-3xl font-bold text-[#171717]">
              Welcome Back
            </h1>

            <p className="mt-2 text-sm text-gray-500">
              Login to continue your movie experience.
            </p>
          </div>

          {registered && (
            <p className="mb-5 rounded-lg bg-green-50 p-3 text-sm text-green-700">
              Account created successfully. Please login.
            </p>
          )}

          {!otpMode ? (
            <>
              {/* PASSWORD LOGIN */}
              <form onSubmit={handleLogin} className="space-y-5">
                <div>
                  <label className="mb-2 block text-sm font-semibold text-gray-700">
                    Email Address
                  </label>

                  <input
                    type="email"
                    value={email}
                    onChange={(e) => handleEmailChange(e.target.value)}
                    placeholder="Enter your email"
                    required
                    autoComplete="email"
                    disabled={isLocked || loading}
                    className="w-full rounded-xl border border-gray-200 px-4 py-3 text-gray-900 outline-none transition focus:border-[#B38A3E] disabled:bg-gray-100"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-semibold text-gray-700">
                    Password
                  </label>

                  <div className="relative">
                    <input
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      required
                      autoComplete="current-password"
                      disabled={isLocked || loading}
                      className="w-full rounded-xl border border-gray-200 px-4 py-3 pr-12 text-gray-900 outline-none transition focus:border-[#B38A3E] disabled:bg-gray-100"
                    />

                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={
                        showPassword ? "Hide password" : "Show password"
                      }
                      aria-pressed={showPassword}
                      className="absolute right-3 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center bg-white text-gray-500 transition hover:text-[#B38A3E]"
                    >
                      {showPassword ? (
                        <EyeOff size={22} strokeWidth={1.8} />
                      ) : (
                        <Eye size={22} strokeWidth={1.8} />
                      )}
                    </button>
                  </div>
                </div>

                {!isLocked && remainingAttempts < 5 && (
                  <p className="rounded-lg bg-amber-50 p-3 text-sm font-medium text-amber-700">
                    {remainingAttempts} login attempt
                    {remainingAttempts === 1 ? "" : "s"} remaining.
                  </p>
                )}

                {!isLocked && error && (
                  <p className="rounded-lg bg-red-50 p-3 text-sm text-red-600">
                    {error}
                  </p>
                )}

                {isLocked && (
                  <div className="rounded-xl border border-red-200 bg-red-50 p-5 text-center">
                    <p className="text-sm font-semibold text-red-700">
                      Login Temporarily Locked
                    </p>

                    <p className="mt-2 text-xs text-red-600">
                      You entered incorrect credentials 5 times.
                      Please wait before trying again.
                    </p>

                    <p className="mt-4 font-mono text-4xl font-bold tracking-wider text-red-700">
                      {formatTime(lockSeconds)}
                    </p>

                    <p className="mt-2 text-xs text-red-500">
                      Password login will be available when the timer ends.
                    </p>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading || isLocked}
                  className="w-full rounded-xl bg-[#171717] py-3.5 font-semibold text-white transition hover:bg-[#B38A3E] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isLocked
                    ? `Try Again in ${formatTime(lockSeconds)}`
                    : loading
                      ? "Logging In..."
                      : "Login"}
                </button>
              </form>

              {/* EMAIL OTP OPTION - ONLY DURING PASSWORD LOCKOUT */}
              {isLocked && (
                <>
                  <div className="my-6 flex items-center gap-3">
                    <div className="h-px flex-1 bg-gray-200" />
                    <span className="text-xs font-medium text-gray-400">
                      OR
                    </span>
                    <div className="h-px flex-1 bg-gray-200" />
                  </div>

                  <button
                    type="button"
                    onClick={handleRequestOtp}
                    disabled={otpLoading}
                    className="flex w-full items-center justify-center gap-2 rounded-xl border border-[#B38A3E] bg-white py-3.5 font-semibold text-[#A77C2F] transition hover:bg-[#FBF7EF] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {otpLoading ? "Sending OTP..." : "Login with Email OTP"}
                  </button>

                  {otpError && (
                    <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-600">
                      {otpError}
                    </p>
                  )}

                  <p className="mt-3 text-center text-xs text-gray-400">
                    Receive a verification code at your previously entered email.
                  </p>
                </>
              )}
            </>
          ) : (
            /* OTP VERIFICATION */
            <div>
              <div className="mb-6 text-center">
                <h2 className="text-xl font-bold text-[#171717]">
                  Verify Your Email
                </h2>

                <p className="mt-2 text-sm text-gray-500">
                  Enter the 6-digit OTP sent to your registered email.
                </p>
              </div>

              {otpMessage && (
                <p className="mb-4 rounded-lg bg-green-50 p-3 text-center text-sm text-green-700">
                  {otpMessage}
                </p>
              )}

              <form onSubmit={handleVerifyOtp} className="space-y-5">
                <div>
                  <label className="mb-2 block text-sm font-semibold text-gray-700">
                    Verification Code
                  </label>

                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={otp}
                    onChange={(e) =>
                      setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))
                    }
                    placeholder="Enter 6-digit OTP"
                    required
                    className="w-full rounded-xl border border-gray-200 px-4 py-4 text-center text-2xl font-bold tracking-[0.5em] text-gray-900 outline-none transition focus:border-[#B38A3E]"
                  />
                </div>

                {otpError && (
                  <p className="rounded-lg bg-red-50 p-3 text-sm text-red-600">
                    {otpError}
                  </p>
                )}

                <div className="text-center">
                  {otpSeconds > 0 ? (
                    <p className="text-sm text-gray-500">
                      OTP expires in{" "}
                      <span className="font-semibold text-[#A77C2F]">
                        {formatTime(otpSeconds)}
                      </span>
                    </p>
                  ) : (
                    <p className="text-sm font-medium text-red-600">
                      OTP expired. Request a new code.
                    </p>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={
                    otpLoading || otp.length !== 6 || otpSeconds <= 0
                  }
                  className="w-full rounded-xl bg-[#171717] py-3.5 font-semibold text-white transition hover:bg-[#B38A3E] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {otpLoading ? "Verifying..." : "Verify & Login"}
                </button>
              </form>

              <div className="mt-5 text-center">
                <button
                  type="button"
                  onClick={handleRequestOtp}
                  disabled={otpLoading || resendSeconds > 0}
                  className="text-sm font-semibold text-[#A77C2F] hover:underline disabled:cursor-not-allowed disabled:text-gray-400"
                >
                  {resendSeconds > 0
                    ? `Resend OTP in ${formatTime(resendSeconds)}`
                    : "Resend OTP"}
                </button>
              </div>

              <button
                type="button"
                onClick={handlePasswordMode}
                className="mt-5 w-full text-sm font-medium text-gray-500 transition hover:text-black"
              >
                ← Back to Password Login
              </button>
            </div>
          )}

          <p className="mt-7 text-center text-sm text-gray-500">
            Don't have an account?{" "}
            <Link
              href="/register"
              className="font-bold text-[#A77C2F] hover:underline"
            >
              Create Account
            </Link>
          </p>
        </div>

        <p className="mt-6 text-center text-xs text-gray-400">
          © CineBook. All rights reserved.
        </p>
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F8F5EF]" />}>
      <LoginForm />
    </Suspense>
  );
}
