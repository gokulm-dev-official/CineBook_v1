
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

interface BookingConfirmation {
  movieTitle: string;
  customerName: string;
  customerEmail: string;
  showDate: string;
  showTime: string;
  seats: string[];
  bookingCodes: {
    seat: string;
    bookingCode: string;
  }[];
}

export default function BookingConfirmationPage() {
  const router = useRouter();

  const [booking, setBooking] =
    useState<BookingConfirmation | null>(null);

  useEffect(() => {
    const savedBooking = sessionStorage.getItem(
      "cinebook-confirmation"
    );

    if (savedBooking) {
      try {
        setBooking(JSON.parse(savedBooking));
      } catch {
        router.replace("/");
      }
    } else {
      router.replace("/");
    }
  }, [router]);

  if (!booking) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#faf9f6]">
        <p className="text-gray-500">Loading confirmation...</p>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#faf9f6] px-5 py-12 text-black">
      <div className="mx-auto max-w-2xl">

        {/* Success Header */}
        <section className="rounded-2xl border border-[#e8dfcf] bg-white p-8 text-center">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-green-100">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="h-10 w-10 text-green-600"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2.5}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M5 13l4 4L19 7"
              />
            </svg>
          </div>

          <p className="mt-6 text-sm font-semibold uppercase tracking-[3px] text-[#b38b36]">
            CineBook
          </p>

          <h1 className="mt-3 text-3xl font-bold">
            Booking Confirmed!
          </h1>

          <p className="mt-3 text-gray-500">
            Your movie tickets have been booked successfully.
          </p>
        </section>

        {/* Booking Details */}
        <section className="mt-6 rounded-2xl border border-[#e8dfcf] bg-white p-7">
          <div className="mb-6 border-b border-dashed border-gray-300 pb-5">
            <p className="text-sm text-gray-500">Movie</p>

            <h2 className="mt-2 text-3xl font-bold">
              {booking.movieTitle}
            </h2>
          </div>

          <div className="grid grid-cols-2 gap-6">
            <div>
              <p className="text-sm text-gray-500">Customer</p>
              <p className="mt-2 font-semibold">
                {booking.customerName}
              </p>
            </div>

            <div>
              <p className="text-sm text-gray-500">Email</p>
              <p className="mt-2 break-all font-semibold">
                {booking.customerEmail}
              </p>
            </div>

            <div>
              <p className="text-sm text-gray-500">Show Date</p>
              <p className="mt-2 font-semibold">
                {booking.showDate}
              </p>
            </div>

            <div>
              <p className="text-sm text-gray-500">Show Time</p>
              <p className="mt-2 font-semibold">
                {booking.showTime}
              </p>
            </div>

            <div className="col-span-2">
              <p className="text-sm text-gray-500">Selected Seats</p>

              <div className="mt-3 flex flex-wrap gap-2">
                {booking.seats.map((seat) => (
                  <span
                    key={seat}
                    className="rounded-lg bg-[#b38b36] px-4 py-2 font-bold text-white"
                  >
                    {seat}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Booking References */}
          <div className="mt-8 border-t border-dashed border-gray-300 pt-6">
            <h3 className="mb-4 text-lg font-bold">
              Booking References
            </h3>

            <div className="space-y-3">
              {booking.bookingCodes.map((item) => (
                <div
                  key={item.bookingCode}
                  className="flex flex-col justify-between gap-2 rounded-lg bg-[#faf9f6] p-4 sm:flex-row sm:items-center"
                >
                  <span className="font-semibold">
                    Seat {item.seat}
                  </span>

                  <span className="break-all text-sm font-bold text-[#b38b36]">
                    {item.bookingCode}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Actions */}
        <div className="mt-7 grid gap-4 sm:grid-cols-2">
          <button
            onClick={() => router.push("/")}
            className="rounded-lg bg-black px-6 py-4 font-semibold text-white transition hover:bg-[#b38b36]"
          >
            Back to Home
          </button>

          <button
            onClick={() => router.push("/my-bookings")}
            className="rounded-lg border border-[#b38b36] px-6 py-4 font-semibold text-[#b38b36] transition hover:bg-[#b38b36] hover:text-white"
          >
            My Bookings
          </button>
        </div>

        <p className="mt-8 text-center text-sm text-gray-500">
          Thank you for choosing CineBook!
        </p>

      </div>
    </main>
  );
}
