
"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import axios from "axios";

import api from "@/lib/axios";
import { useAuth } from "@/context/AuthContext";

interface Booking {
  id: number;
  booking_code: string;
  customer_name: string;
  customer_email: string;
  seat_number: string;
  status: "BOOKED" | "CANCELLED";
  show_date: string;
  show_time: string;
  movie_title: string;
}

export default function MyBookingsPage() {
  const router = useRouter();

  const { user, loading: authLoading } = useAuth();

  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [cancellingCode, setCancellingCode] = useState("");

  // Automatically retrieve bookings using the logged-in session.
  const getBookings = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await api.get("/bookings/my-bookings");

      setBookings(response.data.bookings || []);
    } catch (error) {
      console.error("Bookings API Error:", error);

      if (axios.isAxiosError(error)) {
        if (error.response?.status === 401) {
          router.replace("/login");
          return;
        }

        setError(
          error.response?.data?.message ||
            "Unable to retrieve bookings. Please try again."
        );
      } else {
        setError("Something went wrong.");
      }
    } finally {
      setLoading(false);
    }
  }, [router]);

  // Redirect guests to login.
  useEffect(() => {
    if (!authLoading && !user) {
      router.replace("/login");
    }
  }, [authLoading, user, router]);

  // Load booking history after authentication.
  useEffect(() => {
    if (!authLoading && user?.role === "customer") {
      getBookings();
    } else if (!authLoading && user?.role !== "customer") {
      setLoading(false);
    }
  }, [authLoading, user, getBookings]);

  // Cancel only the logged-in customer's booking.
  const cancelBooking = async (bookingCode: string) => {
    const confirmed = window.confirm(
      "Are you sure you want to cancel this booking?"
    );

    if (!confirmed) return;

    try {
      setCancellingCode(bookingCode);
      setError("");

      const response = await api.patch(
        `/bookings/${bookingCode}/cancel`
      );

      if (response.data.success) {
        alert("Booking cancelled successfully!");

        await getBookings();
      }
    } catch (error) {
      console.error("Cancellation Error:", error);

      if (axios.isAxiosError(error)) {
        setError(
          error.response?.data?.message ||
            "Unable to cancel booking."
        );

        if (error.response?.status === 401) {
          router.replace("/login");
        }
      } else {
        setError("Something went wrong.");
      }
    } finally {
      setCancellingCode("");
    }
  };

  if (authLoading || !user || loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#faf9f6] text-black">
        <p className="text-gray-600">
          Loading your bookings...
        </p>
      </main>
    );
  }

  if (user.role !== "customer") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#faf9f6] px-5 text-black">
        <div className="text-center">
          <h1 className="text-2xl font-bold">
            Customer Access Only
          </h1>

          <p className="mt-3 text-gray-500">
            This page is available only for customer accounts.
          </p>

          <button
            onClick={() => router.push("/")}
            className="mt-6 rounded-lg bg-black px-6 py-3 text-white"
          >
            Back to Home
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#faf9f6] px-5 py-10 text-black">
      <div className="mx-auto max-w-5xl">

        {/* Navigation */}
        <nav className="mb-12 flex items-center justify-between">
          <button
            onClick={() => router.push("/")}
            className="text-2xl font-bold tracking-tight"
          >
            Cine<span className="text-[#b38b36]">Book.</span>
          </button>

          <button
            onClick={() => router.push("/")}
            className="rounded-lg border border-gray-300 px-5 py-2 text-sm font-medium hover:border-[#b38b36]"
          >
            ← Home
          </button>
        </nav>

        {/* Heading */}
        <section className="mb-10">
          <p className="text-sm font-semibold uppercase tracking-[3px] text-[#b38b36]">
            Your Account
          </p>

          <h1 className="mt-3 text-4xl font-bold">
            My Bookings
          </h1>

          <p className="mt-3 text-gray-600">
            Welcome, {user.name}. View and manage your movie ticket bookings.
          </p>

          <p className="mt-2 text-sm text-gray-500">
            {user.email}
          </p>
        </section>

        {/* Error */}
        {error && (
          <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-600">
            {error}

            <button
              onClick={getBookings}
              className="ml-3 font-semibold underline"
            >
              Try Again
            </button>
          </div>
        )}

        {/* Booking Results */}
        <section>
          <div className="mb-6 flex items-center justify-between">
            <h2 className="text-2xl font-bold">
              Booking History
            </h2>

            <span className="text-sm text-gray-500">
              {bookings.length} booking(s)
            </span>
          </div>

          {bookings.length === 0 ? (
            <div className="rounded-2xl border border-[#e8dfcf] bg-white p-10 text-center">
              <h3 className="text-xl font-bold">
                No Bookings Found
              </h3>

              <p className="mt-2 text-gray-500">
                You haven't booked any movie tickets yet.
              </p>

              <button
                onClick={() => router.push("/")}
                className="mt-6 rounded-lg bg-black px-6 py-3 font-semibold text-white transition hover:bg-[#b38b36]"
              >
                Explore Movies
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              {bookings.map((booking) => (
                <article
                  key={booking.id}
                  className="rounded-2xl border border-[#e8dfcf] bg-white p-6"
                >
                  <div className="flex flex-col justify-between gap-4 sm:flex-row">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wider text-[#b38b36]">
                        Movie Ticket
                      </p>

                      <h3 className="mt-2 text-2xl font-bold">
                        {booking.movie_title}
                      </h3>

                      <p className="mt-2 text-sm text-gray-500">
                        Booking Code: {booking.booking_code}
                      </p>
                    </div>

                    <div>
                      <span
                        className={`inline-block rounded-full px-4 py-2 text-xs font-bold ${
                          booking.status === "BOOKED"
                            ? "bg-green-100 text-green-700"
                            : "bg-red-100 text-red-600"
                        }`}
                      >
                        {booking.status}
                      </span>
                    </div>
                  </div>

                  <div className="my-6 grid grid-cols-2 gap-5 border-y border-gray-100 py-5 sm:grid-cols-4">
                    <div>
                      <p className="text-xs text-gray-500">
                        Show Date
                      </p>

                      <p className="mt-2 font-semibold">
                        {booking.show_date}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-gray-500">
                        Show Time
                      </p>

                      <p className="mt-2 font-semibold">
                        {booking.show_time}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-gray-500">
                        Seat Number
                      </p>

                      <p className="mt-2 font-semibold">
                        {booking.seat_number}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-gray-500">
                        Customer
                      </p>

                      <p className="mt-2 font-semibold">
                        {booking.customer_name}
                      </p>
                    </div>
                  </div>

                  {booking.status === "BOOKED" && (
                    <button
                      onClick={() =>
                        cancelBooking(booking.booking_code)
                      }
                      disabled={
                        cancellingCode === booking.booking_code
                      }
                      className="rounded-lg border border-red-300 px-5 py-2.5 text-sm font-semibold text-red-600 transition hover:bg-red-50 disabled:opacity-50"
                    >
                      {cancellingCode === booking.booking_code
                        ? "Cancelling..."
                        : "Cancel Booking"}
                    </button>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Footer */}
        <footer className="mt-16 border-t border-[#e8dfcf] pt-6 text-center text-sm text-gray-500">
          © 2026 CineBook. All rights reserved.
        </footer>

      </div>
    </main>
  );
}
