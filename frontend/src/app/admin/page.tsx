
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import api from "@/lib/axios";
import { useAdminAuth } from "@/context/AdminAuthContext";

interface Booking {
  id: number;
  booking_code: string;
  customer_name: string;
  customer_email: string;
  seat_number: string;
  status: string;
}

interface Show {
  show_id: number;
  movie_id: number;
  movie_title: string;
  show_date: string;
  show_time: string;
  bookings: Booking[];
}

interface MoviePoster {
  id: number;
  image: string;
  genre: string;
  rating: string;
}

const moviePosters: MoviePoster[] = [
  {
    id: 1,
    genre: "Action / Thriller",
    rating: "8.4",
    image:
      "https://akm-img-a-in.tosshub.com/indiatoday/images/story/media_bank/202310/thalapathy-vijay--leo-trailer--leo-055254961-3x4.jpg?VersionId=KyHENRVeoTxwDpgTUBKD.bskddYXVn0I",
  },
  {
    id: 2,
    genre: "Action / Crime",
    rating: "8.3",
    image:
      "https://image.tmdb.org/t/p/original/k340hGNTfE0DYlDqXRJfMyXJtDx.jpg",
  },
  {
    id: 3,
    genre: "Action / Comedy",
    rating: "7.2",
    image:
      "https://images.fandango.com/ImageRenderer/0/0/redesign/static/img/default_poster--dark-mode.png/0/images/masterrepository/Fandango/232535/Jailer-posterart.jpg",
  },
  {
    id: 4,
    genre: "Action / Drama",
    rating: "7.5",
    image:
      "https://actorvijaysethupathi.com/uploads/film/posters/d38100d884a0202219f7f1861f1691fd.jpg",
  },
];

const seatNumbers = Array.from(
  { length: 20 },
  (_, index) =>
    `${String.fromCharCode(65 + Math.floor(index / 5))}${(index % 5) + 1}`
);

const SLOTS_PER_PAGE = 12;

export default function AdminDashboard() {
  const router = useRouter();

  const {
    user,
    loading: authLoading,
    logoutAdmin,
  } = useAdminAuth();

  const dateSectionRef = useRef<HTMLElement>(null);
  const seatsSectionRef = useRef<HTMLElement>(null);

  const [shows, setShows] = useState<Show[]>([]);
  const [selectedMovie, setSelectedMovie] = useState<number | null>(null);
  const [selectedDate, setSelectedDate] = useState("");
  const [selectedShowId, setSelectedShowId] = useState("");
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);

  const [showAllSlots, setShowAllSlots] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // ADMIN LOGOUT
  const handleLogout = async () => {
    try {
      await logoutAdmin();
      router.replace("/admin/login");
    } catch (error) {
      console.error("Admin logout error:", error);
    }
  };

  const loadDashboard = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await api.get("/bookings/admin/dashboard");

      if (response.data.success) {
        setShows(response.data.shows || []);
      } else {
        setError("Unable to load booking details.");
      }
    } catch (err: any) {
      console.error("Admin dashboard error:", err);

      if (err.response?.status === 401) {
        router.replace("/admin/login");
        return;
      }

      if (err.response?.status === 403) {
        setError("Admin access only.");
        return;
      }

      setError("Unable to connect to the CineBook server.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    if (authLoading) return;

    if (!user) {
      router.replace("/admin/login");
      return;
    }

    if (user.role !== "admin") {
      setError("Admin access only.");
      setLoading(false);
      return;
    }

    loadDashboard();
  }, [user, authLoading, router, loadDashboard]);

  const movies = useMemo(() => {
    return Array.from(
      new Map(
        shows.map((show) => [show.movie_id, show.movie_title])
      ),
      ([id, title]) => ({
        id: Number(id),
        title: String(title),
      })
    );
  }, [shows]);

  const selectedMovieShows = useMemo(
    () => shows.filter((show) => show.movie_id === selectedMovie),
    [shows, selectedMovie]
  );

  const availableDates = useMemo(
    () => [...new Set(selectedMovieShows.map((show) => show.show_date))].sort(),
    [selectedMovieShows]
  );

  const availableTimeSlots = useMemo(
    () => selectedMovieShows.filter((show) => show.show_date === selectedDate),
    [selectedMovieShows, selectedDate]
  );

  const selectedShow = selectedMovieShows.find(
    (show) => String(show.show_id) === selectedShowId
  );

  const bookedSeats = selectedShow?.bookings || [];

  const getPoster = (movieId: number) =>
    moviePosters.find((movie) => movie.id === movieId);

  const formatDate = (date: string) => {
    const [year, month, day] = date.split("-");
    return `${day}-${month}-${year}`;
  };

  // Sort all movie slots by date, time and movie
  const allSlots = useMemo(() => {
    return [...shows].sort((a, b) => {
      const dateCompare = a.show_date.localeCompare(b.show_date);

      if (dateCompare !== 0) return dateCompare;

      const timeCompare = a.show_time.localeCompare(b.show_time);

      if (timeCompare !== 0) return timeCompare;

      return a.movie_title.localeCompare(b.movie_title);
    });
  }, [shows]);

  // Pagination
  const totalPages = Math.max(
    1,
    Math.ceil(allSlots.length / SLOTS_PER_PAGE)
  );

  const paginatedSlots = useMemo(() => {
    const startIndex = (currentPage - 1) * SLOTS_PER_PAGE;

    return allSlots.slice(
      startIndex,
      startIndex + SLOTS_PER_PAGE
    );
  }, [allSlots, currentPage]);

  useEffect(() => {
    setCurrentPage((page) => Math.min(page, totalPages));
  }, [totalPages]);

  const handleMovieSelect = (movieId: number) => {
    setShowAllSlots(false);
    setSelectedMovie(movieId);
    setSelectedDate("");
    setSelectedShowId("");
    setSelectedBooking(null);

    setTimeout(() => {
      dateSectionRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }, 150);
  };

  const handleDateSelect = (date: string) => {
    setSelectedDate(date);
    setSelectedShowId("");
    setSelectedBooking(null);
  };

  const handleTimeSelect = (showId: number) => {
    setSelectedShowId(String(showId));
    setSelectedBooking(null);

    setTimeout(() => {
      seatsSectionRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }, 150);
  };

  const handleSlotClick = (show: Show) => {
    setShowAllSlots(false);
    setSelectedMovie(show.movie_id);
    setSelectedDate(show.show_date);
    setSelectedShowId(String(show.show_id));
    setSelectedBooking(null);

    setTimeout(() => {
      seatsSectionRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }, 200);
  };

  const handleRefresh = () => {
    setSelectedBooking(null);
    loadDashboard();
  };

  const handleAllSlots = () => {
    setShowAllSlots((previous) => !previous);
    setCurrentPage(1);
    setSelectedBooking(null);
  };

  if (authLoading || loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#faf9f6]">
        <p className="text-gray-500">Loading admin dashboard...</p>
      </main>
    );
  }

  if (!user || user.role !== "admin") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#faf9f6] px-5">
        <div className="text-center">
          <h1 className="text-2xl font-bold">Admin Access Only</h1>
          <p className="mt-3 text-gray-500">
            {error || "Please sign in with an administrator account."}
          </p>
          <button
            onClick={() => router.replace("/admin/login")}
            className="mt-6 rounded-xl bg-[#171717] px-6 py-3 font-semibold text-white"
          >
            Admin Login
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#faf9f6] text-[#171717]">
      {/* HEADER */}
      <header className="border-b border-gray-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-5">
          <div>
            <h1 className="text-2xl font-black">
              CINE<span className="text-[#c18b35]">BOOK.</span>
            </h1>
            <p className="mt-1 text-xs text-gray-500">
              Theatre Admin Dashboard
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              onClick={handleAllSlots}
              className={`rounded-full border px-4 py-2 text-sm font-semibold transition ${
                showAllSlots
                  ? "border-[#c18b35] bg-[#c18b35] text-white"
                  : "border-[#c18b35] text-[#a57524] hover:bg-[#c18b35] hover:text-white"
              }`}
            >
              {showAllSlots ? "Back to Dashboard" : "All Booking Slots"}
            </button>

            <button
              onClick={handleRefresh}
              className="rounded-full border border-gray-200 px-4 py-2 text-sm font-semibold transition hover:border-[#c18b35]"
            >
              Refresh
            </button>

            <button
              onClick={() => router.push("/")}
              className="rounded-full bg-[#171717] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#c18b35]"
            >
              Home
            </button>

            {/* ADMIN LOGOUT BUTTON */}
            <button
              onClick={handleLogout}
              className="rounded-full border border-red-200 px-5 py-2.5 text-sm font-semibold text-red-600 transition hover:bg-red-50"
            >
              Logout
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-6 py-10">
        {error && (
          <div className="mb-6 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-600">
            {error}
          </div>
        )}

        {/* ALL BOOKING SLOTS VIEW */}

        {showAllSlots ? (
          <section>
            <div className="mb-8">
              <p className="text-sm font-bold uppercase tracking-[0.2em] text-[#c18b35]">
                Theatre Overview
              </p>
              <h2 className="mt-2 text-3xl font-bold">
                All Movie Booking Slots
              </h2>
              <p className="mt-2 text-gray-500">
                View complete seat availability for every movie and show timing.
              </p>
            </div>

            {/* OVERALL SUMMARY */}
            <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-gray-200 bg-white p-5">
                <p className="text-sm text-gray-500">Total Show Slots</p>
                <p className="mt-2 text-3xl font-bold">{shows.length}</p>
              </div>

              <div className="rounded-2xl border border-gray-200 bg-white p-5">
                <p className="text-sm text-gray-500">Total Booked Seats</p>
                <p className="mt-2 text-3xl font-bold text-[#c18b35]">
                  {shows.reduce(
                    (total, show) => total + show.bookings.length,
                    0
                  )}
                </p>
              </div>

              <div className="rounded-2xl border border-gray-200 bg-white p-5">
                <p className="text-sm text-gray-500">Total Available Seats</p>
                <p className="mt-2 text-3xl font-bold text-green-600">
                  {shows.reduce(
                    (total, show) =>
                      total + Math.max(0, 20 - show.bookings.length),
                    0
                  )}
                </p>
              </div>
            </div>

            {/* MOVIE-WISE SLOT DETAILS */}
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-4">
              {paginatedSlots.map((show) => {
                const bookedCount = show.bookings.length;
                const availableCount = Math.max(0, 20 - bookedCount);

                return (
                  <div
                    key={show.show_id}
                    className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm"
                  >
                    {/* MOVIE HEADER */}
                    <div className="flex flex-col justify-between gap-4 border-b border-gray-100 p-6 sm:flex-row sm:items-center">
                      <div className="flex items-center gap-4">
                        {getPoster(show.movie_id) && (
                          <img
                            src={getPoster(show.movie_id)?.image}
                            alt={show.movie_title}
                            className="h-20 w-14 rounded-lg object-cover"
                          />
                        )}

                        <div>
                          <h3 className="text-xl font-bold">
                            {show.movie_title}
                          </h3>
                          <p className="mt-1 text-sm text-gray-500">
                            {formatDate(show.show_date)} · {show.show_time}
                          </p>
                          <p className="mt-1 text-xs text-gray-400">
                            Show ID: {show.show_id}
                          </p>
                        </div>
                      </div>

                      <button
                        onClick={() => handleSlotClick(show)}
                        className="rounded-xl bg-[#171717] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#c18b35]"
                      >
                        View Full Details →
                      </button>
                    </div>

                    {/* SEAT SUMMARY */}
                    <div className="grid grid-cols-2 gap-3 p-6 sm:grid-cols-3">
                      <div className="rounded-xl bg-[#c18b35]/10 p-4">
                        <p className="text-xs font-semibold text-[#a57524]">
                          BOOKED SEATS
                        </p>
                        <p className="mt-2 text-2xl font-bold text-[#a57524]">
                          {bookedCount}
                        </p>
                      </div>

                      <div className="rounded-xl bg-green-50 p-4">
                        <p className="text-xs font-semibold text-green-700">
                          AVAILABLE SEATS
                        </p>
                        <p className="mt-2 text-2xl font-bold text-green-700">
                          {availableCount}
                        </p>
                      </div>

                      <div className="col-span-2 rounded-xl bg-gray-50 p-4 sm:col-span-1">
                        <p className="text-xs font-semibold text-gray-500">
                          TOTAL CAPACITY
                        </p>
                        <p className="mt-2 text-2xl font-bold">20</p>
                      </div>
                    </div>

                    {/* THEATRE SCREEN */}
                    <div className="px-6 pb-3">
                      <div className="mx-auto max-w-lg">
                        <div className="h-2 rounded-full bg-gradient-to-r from-transparent via-[#c18b35] to-transparent" />
                        <p className="mt-3 text-center text-xs font-semibold uppercase tracking-[0.3em] text-gray-400">
                          Screen This Way
                        </p>
                      </div>
                    </div>

                    {/* COMPLETE SEAT LAYOUT */}
                    <div className="px-6 pb-8 pt-5">
                      <div className="mx-auto grid max-w-lg grid-cols-5 gap-3 sm:gap-5">
                        {seatNumbers.map((seat) => {
                          const booking = show.bookings.find(
                            (item) => item.seat_number === seat
                          );

                          return (
                            <div
                              key={seat}
                              className="group relative"
                            >
                              <button
                                type="button"
                                disabled={!booking}
                                onClick={() =>
                                  booking && setSelectedBooking(booking)
                                }
                                className={`flex aspect-square w-full items-center justify-center rounded-xl text-sm font-bold transition ${
                                  booking
                                    ? "cursor-pointer bg-[#c18b35] text-white shadow-sm hover:scale-105 hover:bg-[#a57524]"
                                    : "cursor-default bg-gray-100 text-gray-400"
                                }`}
                              >
                                {seat}
                              </button>

                              {/* BOOKED SEAT TOOLTIP */}
                              {booking && (
                                <div className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 hidden w-52 -translate-x-1/2 rounded-xl border border-[#e8dfcf] bg-white p-3 text-left shadow-xl group-hover:block">
                                  <p className="text-xs font-bold text-[#c18b35]">
                                    BOOKED SEAT
                                  </p>
                                  <p className="mt-2 truncate text-sm font-bold text-black">
                                    {booking.customer_name}
                                  </p>
                                  <p className="mt-1 break-all text-xs text-gray-500">
                                    {booking.customer_email}
                                  </p>
                                  <p className="mt-2 text-xs font-semibold text-gray-500">
                                    Seat: {booking.seat_number}
                                  </p>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {/* SEAT LEGEND */}
                      <div className="mt-8 flex flex-wrap items-center justify-center gap-6">
                        <div className="flex items-center gap-2">
                          <span className="h-4 w-4 rounded bg-[#c18b35]" />
                          <span className="text-sm text-gray-600">
                            Booked ({bookedCount})
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="h-4 w-4 rounded bg-gray-200" />
                          <span className="text-sm text-gray-600">
                            Available ({availableCount})
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* PAGINATION */}
            <div className="mt-8 flex flex-col items-center justify-between gap-4 rounded-2xl border border-gray-200 bg-white p-5 sm:flex-row">
              <p className="text-sm text-gray-500">
                Showing {(currentPage - 1) * SLOTS_PER_PAGE + 1}
                {" - "}
                {Math.min(currentPage * SLOTS_PER_PAGE, allSlots.length)}
                {" of "}
                {allSlots.length} show slots
              </p>

              <div className="flex items-center gap-2">
                <button
                  disabled={currentPage === 1}
                  onClick={() =>
                    setCurrentPage((page) => Math.max(1, page - 1))
                  }
                  className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-semibold disabled:opacity-40"
                >
                  Previous
                </button>

                {Array.from(
                  { length: totalPages },
                  (_, index) => index + 1
                ).map((page) => (
                  <button
                    key={page}
                    onClick={() => setCurrentPage(page)}
                    className={`h-9 w-9 rounded-lg text-sm font-bold ${
                      currentPage === page
                        ? "bg-[#c18b35] text-white"
                        : "border border-gray-200 hover:border-[#c18b35]"
                    }`}
                  >
                    {page}
                  </button>
                ))}

                <button
                  disabled={currentPage === totalPages}
                  onClick={() =>
                    setCurrentPage((page) =>
                      Math.min(totalPages, page + 1)
                    )
                  }
                  className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-semibold disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          </section>
        ) : (
          <>
            {/* PAGE TITLE */}
            <div className="mb-10">
              <p className="text-sm font-bold uppercase tracking-[0.2em] text-[#c18b35]">
                Booking Management
              </p>
              <h2 className="mt-2 text-3xl font-bold">
                Manage Movie Bookings
              </h2>
              <p className="mt-2 text-gray-500">
                Select movie, date and timing to view booked seats.
              </p>
            </div>

            {/* STEP 1 - SELECT MOVIE */}
            <section>
              <div className="mb-6 flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#171717] font-bold text-white">
                  1
                </span>
                <div>
                  <h3 className="text-xl font-bold">Choose Movie</h3>
                  <p className="text-sm text-gray-500">
                    Select a movie to view its available dates.
                  </p>
                </div>
              </div>

              {movies.length === 0 ? (
                <div className="rounded-xl border border-gray-200 bg-white p-8 text-center text-gray-500">
                  No movies or shows available.
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4">
                  {movies.map((movie) => {
                    const poster = getPoster(movie.id);
                    const isSelected = selectedMovie === movie.id;

                    return (
                      <button
                        key={movie.id}
                        onClick={() => handleMovieSelect(movie.id)}
                        className={`group overflow-hidden rounded-2xl border-2 bg-white text-left transition hover:-translate-y-1 hover:shadow-xl ${
                          isSelected
                            ? "border-[#c18b35] shadow-lg"
                            : "border-transparent shadow-sm"
                        }`}
                      >
                        <div className="relative aspect-[3/4] overflow-hidden bg-gray-200">
                          {poster && (
                            <img
                              src={poster.image}
                              alt={`${movie.title} poster`}
                              className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                            />
                          )}

                          {isSelected && (
                            <span className="absolute right-3 top-3 rounded-full bg-[#c18b35] px-3 py-1 text-xs font-bold text-white">
                              Selected
                            </span>
                          )}
                        </div>

                        <div className="p-4">
                          <h4 className="text-lg font-bold">{movie.title}</h4>
                          <p className="mt-1 text-sm text-gray-500">
                            {poster?.genre || "Movie"}
                          </p>
                          <p className="mt-3 text-sm font-semibold text-[#c18b35]">
                            {isSelected ? "Movie Selected ✓" : "Select Movie →"}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            {/* STEP 2 - CALENDAR AND TIME SLOTS */}
            {selectedMovie !== null && (
              <section
                ref={dateSectionRef}
                className="mt-12 scroll-mt-24 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm"
              >
                <div className="mb-6 flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#171717] font-bold text-white">
                    2
                  </span>
                  <div>
                    <h3 className="text-xl font-bold">Select Date & Timing</h3>
                    <p className="text-sm text-gray-500">
                      Choose a date first, then select a show time.
                    </p>
                  </div>
                </div>

                <div className="max-w-md">
                  <label className="mb-2 block text-sm font-semibold">
                    Select Show Date
                  </label>

                  <input
                    type="date"
                    value={selectedDate}
                    min={availableDates[0]}
                    max={availableDates[availableDates.length - 1]}
                    onChange={(e) => {
                      const value = e.target.value;

                      if (availableDates.includes(value)) {
                        handleDateSelect(value);
                      } else {
                        handleDateSelect("");
                      }
                    }}
                    className="w-full rounded-xl border border-gray-200 bg-[#faf9f6] px-5 py-4 text-sm outline-none transition focus:border-[#c18b35] focus:ring-2 focus:ring-[#c18b35]/10"
                  />

                  <p className="mt-2 text-xs text-gray-400">
                    Available show dates: {availableDates.length}
                  </p>
                </div>

                {selectedDate && (
                  <div className="mt-8">
                    <h4 className="mb-4 text-sm font-bold">
                      Available Time Slots
                    </h4>

                    {availableTimeSlots.length === 0 ? (
                      <p className="rounded-xl bg-gray-50 p-5 text-sm text-gray-500">
                        No timings available for this date.
                      </p>
                    ) : (
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                        {availableTimeSlots.map((show) => {
                          const isSelected =
                            selectedShowId === String(show.show_id);

                          return (
                            <button
                              key={show.show_id}
                              onClick={() => handleTimeSelect(show.show_id)}
                              className={`rounded-xl border px-4 py-4 text-sm font-semibold transition ${
                                isSelected
                                  ? "border-[#c18b35] bg-[#c18b35] text-white shadow-md"
                                  : "border-gray-200 bg-[#faf9f6] text-gray-700 hover:border-[#c18b35] hover:text-[#c18b35]"
                              }`}
                            >
                              {show.show_time}
                              {isSelected && <span className="ml-1">✓</span>}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </section>
            )}

            {/* STEP 3 - BOOKED SEATS */}
            {selectedShow && (
              <section
                ref={seatsSectionRef}
                className="mt-12 scroll-mt-24 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm"
              >
                <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                  <div className="flex items-center gap-3">
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#171717] font-bold text-white">
                      3
                    </span>
                    <div>
                      <h3 className="text-xl font-bold">Booked Seats</h3>
                      <p className="text-sm text-gray-500">
                        {selectedShow.movie_title} · {formatDate(selectedShow.show_date)} · {selectedShow.show_time}
                      </p>
                    </div>
                  </div>

                  <div className="flex gap-2 text-xs font-semibold">
                    <span className="rounded-full bg-[#c18b35]/10 px-3 py-2 text-[#a57524]">
                      {bookedSeats.length} Booked
                    </span>
                    <span className="rounded-full bg-gray-100 px-3 py-2 text-gray-600">
                      {20 - bookedSeats.length} Available
                    </span>
                  </div>
                </div>

                {/* SEAT LEGEND */}
                <div className="mb-8 flex flex-wrap items-center justify-center gap-6">
                  <div className="flex items-center gap-2">
                    <span className="h-4 w-4 rounded bg-[#c18b35]" />
                    <span className="text-sm text-gray-600">Booked</span>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="h-4 w-4 rounded bg-gray-200" />
                    <span className="text-sm text-gray-600">Available</span>
                  </div>
                </div>

                {/* SCREEN */}
                <div className="mx-auto mb-12 max-w-md">
                  <div className="h-2 rounded-full bg-gradient-to-r from-transparent via-[#c18b35] to-transparent" />
                  <p className="mt-3 text-center text-xs font-semibold uppercase tracking-[0.3em] text-gray-400">
                    Screen This Way
                  </p>
                </div>

                {/* SEAT GRID */}
                <div className="mx-auto grid max-w-md grid-cols-5 gap-3 sm:gap-5">
                  {seatNumbers.map((seat) => {
                    const booking = bookedSeats.find(
                      (item) => item.seat_number === seat
                    );

                    return (
                      <div key={seat} className="group relative flex justify-center">
                        <button
                          type="button"
                          disabled={!booking}
                          onClick={() => booking && setSelectedBooking(booking)}
                          className={`flex aspect-square w-full items-center justify-center rounded-xl text-sm font-bold transition ${
                            booking
                              ? "cursor-pointer bg-[#c18b35] text-white shadow-sm hover:scale-105 hover:bg-[#a57524]"
                              : "cursor-default bg-gray-100 text-gray-400"
                          }`}
                        >
                          {seat}
                        </button>

                        {booking && (
                          <div className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-3 hidden w-56 -translate-x-1/2 rounded-xl border border-[#e8dfcf] bg-white p-4 text-left shadow-xl group-hover:block group-focus-within:block">
                            <p className="text-xs font-bold uppercase tracking-wider text-[#c18b35]">
                              Customer Details
                            </p>

                            <p className="mt-2 truncate text-sm font-bold text-black">
                              {booking.customer_name}
                            </p>

                            <p className="mt-1 break-all text-xs text-gray-500">
                              {booking.customer_email}
                            </p>

                            <div className="mt-3 flex items-center justify-between border-t border-gray-100 pt-3">
                              <span className="text-xs text-gray-500">
                                Seat Number
                              </span>
                              <span className="rounded-md bg-[#c18b35]/10 px-2 py-1 text-xs font-bold text-[#a57524]">
                                {booking.seat_number}
                              </span>
                            </div>

                            <p className="mt-2 text-[11px] text-gray-400">
                              Click to view full booking details
                            </p>

                            <div className="absolute left-1/2 top-full -translate-x-1/2 border-8 border-transparent border-t-white" />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* CUSTOMER BOOKING LIST */}
                <div className="mt-12 border-t border-gray-100 pt-8">
                  <h4 className="mb-5 text-lg font-bold">
                    Customer Booking Details
                  </h4>

                  {bookedSeats.length === 0 ? (
                    <p className="rounded-xl bg-gray-50 p-6 text-center text-sm text-gray-500">
                      No seats booked for this show yet.
                    </p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[550px] text-left text-sm">
                        <thead>
                          <tr className="border-b border-gray-200 text-gray-500">
                            <th className="px-4 py-3">Customer</th>
                            <th className="px-4 py-3">Email</th>
                            <th className="px-4 py-3">Seat</th>
                            <th className="px-4 py-3">Booking Code</th>
                          </tr>
                        </thead>

                        <tbody>
                          {bookedSeats.map((booking) => (
                            <tr
                              key={booking.id}
                              onClick={() => setSelectedBooking(booking)}
                              className="cursor-pointer border-b border-gray-100 transition hover:bg-[#faf9f6]"
                            >
                              <td className="px-4 py-4 font-semibold">
                                {booking.customer_name}
                              </td>
                              <td className="px-4 py-4 text-gray-500">
                                {booking.customer_email}
                              </td>
                              <td className="px-4 py-4">
                                <span className="rounded-lg bg-[#c18b35]/10 px-3 py-1 font-bold text-[#a57524]">
                                  {booking.seat_number}
                                </span>
                              </td>
                              <td className="px-4 py-4 font-medium text-gray-600">
                                {booking.booking_code}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </section>
            )}
          </>
        )}
      </div>

      {/* BOOKING DETAILS MODAL */}
      {selectedBooking && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-5"
          onClick={() => setSelectedBooking(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-7 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-bold">Booking Details</h3>
              <button
                onClick={() => setSelectedBooking(null)}
                className="text-2xl text-gray-400 hover:text-black"
              >
                ×
              </button>
            </div>

            <div className="mt-6 space-y-5">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                  Customer Name
                </p>
                <p className="mt-1 font-semibold">
                  {selectedBooking.customer_name}
                </p>
              </div>

              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                  Email Address
                </p>
                <p className="mt-1 break-all font-semibold">
                  {selectedBooking.customer_email}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                    Seat Number
                  </p>
                  <p className="mt-1 font-bold text-[#c18b35]">
                    {selectedBooking.seat_number}
                  </p>
                </div>

                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                    Status
                  </p>
                  <p className="mt-1 font-bold text-green-600">
                    {selectedBooking.status}
                  </p>
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">
                  Booking Code
                </p>
                <p className="mt-1 break-all font-semibold">
                  {selectedBooking.booking_code}
                </p>
              </div>
            </div>

            <button
              onClick={() => setSelectedBooking(null)}
              className="mt-8 w-full rounded-xl bg-[#171717] py-3.5 font-semibold text-white transition hover:bg-[#c18b35]"
            >
              Close
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
