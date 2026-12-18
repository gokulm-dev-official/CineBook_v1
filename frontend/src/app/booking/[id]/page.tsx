
"use client";

import { Suspense, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import axios from "axios";
import api from "@/lib/axios";
import { useAuth } from "@/context/AuthContext";

const API_URL = "http://localhost:5000/api/shows";

const movies = [
  { id: 1, title: "Leo", language: "Tamil", year: "2023" },
  { id: 2, title: "Vikram", language: "Tamil", year: "2022" },
  { id: 3, title: "Jailer", language: "Tamil", year: "2023" },
  { id: 4, title: "Master", language: "Tamil", year: "2021" },
];

const seats = [
  "A1", "A2", "A3", "A4", "A5",
  "B1", "B2", "B3", "B4", "B5",
  "C1", "C2", "C3", "C4", "C5",
  "D1", "D2", "D3", "D4", "D5",
];

interface Show {
  id: number;
  movie_id: number;
  show_date: string;
  show_time: string;
}

interface IndiaDateTime {
  date: string;
  minutes: number;
}

// ==========================================
// INDIA DATE AND TIME
// ==========================================

function getIndiaDateTime(): IndiaDateTime {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());

  const values = Object.fromEntries(
    parts.map((part) => [part.type, part.value])
  );

  return {
    date: `${values.year}-${values.month}-${values.day}`,
    minutes:
      Number(values.hour) * 60 + Number(values.minute),
  };
}

// ==========================================
// NORMALIZE DATABASE DATE
// ==========================================

function normalizeShowDate(showDate: string) {
  if (!showDate) return "";

  // Handles YYYY-MM-DD and ISO date strings.
  const match = String(showDate).match(
    /^(\d{4}-\d{2}-\d{2})/
  );

  return match ? match[1] : "";
}

// ==========================================
// FUTURE DATE CALCULATION
// ==========================================

function getIndiaDateAfterDays(days: number) {
  const today = getIndiaDateTime().date;

  const [year, month, day] = today.split("-").map(Number);

  const futureDate = new Date(
    Date.UTC(year, month - 1, day + days)
  );

  const nextYear = futureDate.getUTCFullYear();

  const nextMonth = String(
    futureDate.getUTCMonth() + 1
  ).padStart(2, "0");

  const nextDay = String(
    futureDate.getUTCDate()
  ).padStart(2, "0");

  return `${nextYear}-${nextMonth}-${nextDay}`;
}

// ==========================================
// CONVERT SHOWTIME TO MINUTES
// Supports: 9:30 AM, 09:30 AM
// ==========================================

function convertShowTimeToMinutes(showTime: string) {
  if (!showTime) return -1;

  const match = showTime.trim().match(
    /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i
  );

  if (!match) {
    console.error("Invalid showtime format:", showTime);
    return -1;
  }

  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const period = match[3].toUpperCase();

  if (
    hours < 1 ||
    hours > 12 ||
    minutes < 0 ||
    minutes > 59
  ) {
    return -1;
  }

  if (period === "PM" && hours !== 12) {
    hours += 12;
  }

  if (period === "AM" && hours === 12) {
    hours = 0;
  }

  return hours * 60 + minutes;
}

// ==========================================
// CHECK PAST SHOWTIME
// ==========================================

function isPastShow(
  show: Show,
  current: IndiaDateTime
) {
  const showDate = normalizeShowDate(show.show_date);

  if (!showDate) return true;

  if (showDate < current.date) {
    return true;
  }

  if (showDate > current.date) {
    return false;
  }

  const showMinutes = convertShowTimeToMinutes(
    show.show_time
  );

  // Invalid time should never be available.
  if (showMinutes < 0) {
    return true;
  }

  return showMinutes <= current.minutes;
}

// ==========================================
// MAIN BOOKING PAGE
// ==========================================

export default function BookingPage() {
  return (
    <Suspense
      fallback={
        <main className="flex min-h-screen items-center justify-center bg-[#faf9f6]">
          Loading booking page...
        </main>
      }
    >
      <BookingContent />
    </Suspense>
  );
}

// ==========================================
// BOOKING CONTENT
// ==========================================

function BookingContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();

  // Authentication context
  const {
    user,
    loading: authLoading,
  } = useAuth();

  // Movie information
  const movieId = Number(params.id);

  const validMovieId =
    Number.isInteger(movieId) && movieId > 0;

  const movie = movies.find(
    (item) => item.id === movieId
  );

  // ==========================================
  // STATES
  // ==========================================

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");

  const [date, setDate] = useState("");
  const [time, setTime] = useState("");

  const [selectedShowId, setSelectedShowId] =
    useState<number | null>(null);

  const [selectedSeats, setSelectedSeats] =
    useState<string[]>([]);

  const [shows, setShows] = useState<Show[]>([]);

  const [loadingShows, setLoadingShows] =
    useState(true);

  const [showError, setShowError] = useState("");

  const [currentTime, setCurrentTime] =
    useState<IndiaDateTime>(getIndiaDateTime());

  const [bookedSeats, setBookedSeats] =
    useState<string[]>([]);

  const [loadingSeats, setLoadingSeats] =
    useState(false);

  // Date picker limits
  const minimumDate = currentTime.date;
  const maximumDate = getIndiaDateAfterDays(6);

  // ==========================================
  // AUTHENTICATION REDIRECT
  // ==========================================

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace(
        `/login?redirect=/booking/${movieId}`
      );
    }
  }, [authLoading, user, movieId, router]);

  // ==========================================
  // POPULATE CUSTOMER DETAILS
  // ==========================================

  useEffect(() => {
    if (user) {
      setName(user.name);
      setEmail(user.email);
    }
  }, [user]);

  // ==========================================
  // REFRESH CURRENT TIME EVERY 30 SECONDS
  // ==========================================

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(getIndiaDateTime());
    }, 30000);

    return () => clearInterval(timer);
  }, []);

  // ==========================================
  // LOAD MOVIE SHOWS
  // ==========================================

  useEffect(() => {
    let isMounted = true;

    const getShows = async () => {
      if (!validMovieId || !movie) {
        setLoadingShows(false);
        setShows([]);
        return;
      }

      try {
        setLoadingShows(true);
        setShowError("");

        const response = await axios.get(
          `${API_URL}/${movieId}`
        );

        if (isMounted) {
          setShows(response.data.shows || []);
        }
      } catch (error) {
        console.error("Shows API Error:", error);

        if (isMounted) {
          setShowError(
            "Unable to load showtimes. Please try again."
          );
        }
      } finally {
        if (isMounted) {
          setLoadingShows(false);
        }
      }
    };

    getShows();

    return () => {
      isMounted = false;
    };
  }, [movieId, validMovieId]);

  // ==========================================
  // FILTER UPCOMING SHOWS
  // ==========================================

  const availableShows = shows
  .filter((show) => {
    const showDate = normalizeShowDate(show.show_date);

    if (showDate !== date) {
      return false;
    }

    return !isPastShow(show, currentTime);
  })
  .sort((a, b) => {
    return (
      convertShowTimeToMinutes(a.show_time) -
      convertShowTimeToMinutes(b.show_time)
    );
  });

  // ==========================================
  // LOAD BOOKED SEATS
  // ==========================================

  const getBookedSeats = async (showId: number) => {
    try {
      setLoadingSeats(true);
      setBookedSeats([]);

      const response = await axios.get(
        `http://localhost:5000/api/bookings/show/${showId}`
      );

      setBookedSeats(response.data.bookedSeats || []);
    } catch (error) {
      console.error("Booked Seats API Error:", error);

      alert("Unable to load seat availability.");
    } finally {
      setLoadingSeats(false);
    }
  };

  // ==========================================
  // SEAT SELECTION
  // ==========================================

  const toggleSeat = (seat: string) => {
    setSelectedSeats((previous) =>
      previous.includes(seat)
        ? previous.filter((item) => item !== seat)
        : [...previous, seat]
    );
  };

  // ==========================================
  // DATE CHANGE
  // ==========================================

  const handleDateChange = (newDate: string) => {
    setDate(newDate);
    setTime("");
    setSelectedShowId(null);
    setSelectedSeats([]);
    setBookedSeats([]);
  };

  // ==========================================
  // SHOWTIME SELECTION
  // ==========================================

  const handleShowChange = (show: Show) => {
    // Always check the latest Indian time.
    if (isPastShow(show, getIndiaDateTime())) {
      alert(
        "This show has already started or ended."
      );
      setCurrentTime(getIndiaDateTime());
      return;
    }

    setTime(show.show_time);
    setSelectedShowId(show.id);
    setSelectedSeats([]);

    getBookedSeats(show.id);
  };

  // ==========================================
  // BOOKING FUNCTION
  // ==========================================

  const handleBooking = async () => {
    if (
      !name.trim() ||
      !email.trim() ||
      !date ||
      !time ||
      !selectedShowId ||
      selectedSeats.length === 0
    ) {
      alert(
        "Please fill all details and select at least one seat."
      );
      return;
    }

    // Verify selected show
    const selectedShow = shows.find(
      (show) => show.id === selectedShowId
    );

    if (!selectedShow) {
      alert("Selected show not found.");
      return;
    }

    // Recheck latest IST before booking
    if (isPastShow(selectedShow, getIndiaDateTime())) {
      alert(
        "This show has already started or ended. Please select another show."
      );

      setSelectedShowId(null);
      setSelectedSeats([]);
      setTime("");
      setBookedSeats([]);
      setCurrentTime(getIndiaDateTime());

      return;
    }

    try {
      const response = await api.post(
        "/bookings",
        {
          showId: selectedShowId,
          customerName: name,
          customerEmail: email,
          seats: selectedSeats,
        }
      );

      if (response.data.success) {
        const bookingDetails = {
          ...response.data.booking,
          movieTitle: movie?.title ?? "Movie",
          showDate: date,
          showTime: time,
        };

        sessionStorage.setItem(
          "cinebook-confirmation",
          JSON.stringify(bookingDetails)
        );

        router.push("/booking-confirmation");
      }
    } catch (error) {
      if (axios.isAxiosError(error)) {
        alert(
          error.response?.data?.message ||
            "Booking failed. Please try again."
        );

        if (error.response?.status === 409) {
          await getBookedSeats(selectedShowId);
          setSelectedSeats([]);
        }

        if (error.response?.status === 400) {
          setSelectedShowId(null);
          setSelectedSeats([]);
          setTime("");
          setBookedSeats([]);
          setCurrentTime(getIndiaDateTime());
        }
      } else {
        alert("Something went wrong.");
      }
    }
  };

  // ==========================================
  // AUTHENTICATION LOADING
  // ==========================================

  if (authLoading || !user) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#faf9f6]">
        <p className="text-gray-600">
          Checking your login...
        </p>
      </main>
    );
  }

  // ==========================================
  // INVALID MOVIE
  // ==========================================

  if (!movie) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#faf9f6]">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-black">
            Movie Not Found
          </h1>

          <button
            onClick={() => router.push("/")}
            className="mt-5 rounded-lg bg-black px-6 py-3 text-white"
          >
            Back to Home
          </button>
        </div>
      </main>
    );
  }

  // ==========================================
  // BOOKING UI
  // ==========================================

  return (
    <main className="min-h-screen bg-[#faf9f6] px-5 py-10 text-black">
      <div className="mx-auto max-w-5xl">

        <button
          onClick={() => router.push("/")}
          className="mb-8 text-sm font-medium text-gray-600 hover:text-black"
        >
          ← Back to Movies
        </button>

        {/* HEADER */}

        <div className="mb-10">
          <p className="text-sm font-semibold uppercase tracking-[3px] text-[#b38b36]">
            CineBook
          </p>

          <h1 className="mt-2 text-4xl font-bold">
            Book Your Tickets
          </h1>

          <p className="mt-2 text-gray-600">
            Complete your details and select your preferred seats.
          </p>
        </div>

        {/* MOVIE DETAILS */}

        <section className="mb-8 rounded-2xl border border-[#e8dfcf] bg-white p-6">
          <p className="text-sm text-gray-500">
            Selected Movie
          </p>

          <h2 className="mt-2 text-2xl font-bold">
            {movie.title}
          </h2>

          <p className="mt-1 text-sm text-gray-500">
            {movie.language} • {movie.year}
          </p>
        </section>

        {/* CUSTOMER DETAILS */}

        <section className="mb-8 rounded-2xl border border-[#e8dfcf] bg-white p-6">
          <h2 className="mb-5 text-xl font-bold">
            Customer Details
          </h2>

          <div className="grid gap-5 md:grid-cols-2">
            <div>
              <label className="mb-2 block text-sm font-medium">
                Your Name
              </label>

              <input
                type="text"
                value={name}
                readOnly
                placeholder="Your registered name"
                className="w-full rounded-lg border border-gray-300 bg-gray-50 px-4 py-3 outline-none"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium">
                Email Address
              </label>

              <input
                type="email"
                value={email}
                readOnly
                placeholder="Your registered email"
                className="w-full rounded-lg border border-gray-300 bg-gray-50 px-4 py-3 outline-none"
              />
            </div>
          </div>
        </section>

        {/* DATE SELECTION */}

        <section className="mb-8 rounded-2xl border border-[#e8dfcf] bg-white p-6">
          <h2 className="mb-5 text-xl font-bold">
            Select Date
          </h2>

          <input
            type="date"
            min={minimumDate}
            max={maximumDate}
            value={date}
            onChange={(e) =>
              handleDateChange(e.target.value)
            }
            className="rounded-lg border border-gray-300 px-4 py-3 outline-none focus:border-[#b38b36]"
          />

          <p className="mt-3 text-xs text-gray-500">
            Booking available for the next 7 days only.
          </p>
        </section>

        {/* SHOWTIME SELECTION */}

        <section className="mb-8 rounded-2xl border border-[#e8dfcf] bg-white p-6">
          <h2 className="mb-5 text-xl font-bold">
            Select Showtime
          </h2>

          {!date && (
            <p className="text-sm text-gray-500">
              Please select a date first.
            </p>
          )}

          {date && loadingShows && (
            <p className="text-sm text-gray-500">
              Loading showtimes...
            </p>
          )}

          {date && !loadingShows && showError && (
            <p className="text-sm text-red-600">
              {showError}
            </p>
          )}

          {date &&
            !loadingShows &&
            !showError &&
            availableShows.length === 0 && (
              <p className="text-sm text-gray-500">
                No upcoming shows available for this date.
              </p>
            )}

          <div className="flex flex-wrap gap-3">
            {availableShows.map((show) => (
              <button
                key={show.id}
                onClick={() => handleShowChange(show)}
                className={`rounded-lg border px-5 py-3 text-sm font-medium transition ${
                  selectedShowId === show.id
                    ? "border-[#b38b36] bg-[#b38b36] text-white"
                    : "border-gray-300 bg-white hover:border-[#b38b36]"
                }`}
              >
                {show.show_time}
              </button>
            ))}
          </div>
        </section>

        {/* SEAT SELECTION */}

        <section className="mb-8 rounded-2xl border border-[#e8dfcf] bg-white p-6">
          <h2 className="mb-5 text-xl font-bold">
            Select Your Seats
          </h2>

          {!selectedShowId ? (
            <p className="text-sm text-gray-500">
              Please select a showtime first.
            </p>
          ) : (
            <>
              <div className="mb-8 rounded-lg bg-gray-100 py-3 text-center text-sm font-semibold tracking-[4px] text-gray-600">
                SCREEN
              </div>

              <div className="mx-auto grid max-w-md grid-cols-5 gap-3">
                {seats.map((seat) => (
                  <button
                    key={seat}
                    disabled={
                      bookedSeats.includes(seat) ||
                      loadingSeats
                    }
                    onClick={() => toggleSeat(seat)}
                    className={`rounded-lg border py-3 text-sm font-semibold transition ${
                      bookedSeats.includes(seat)
                        ? "cursor-not-allowed border-red-300 bg-red-100 text-red-500"
                        : selectedSeats.includes(seat)
                        ? "border-[#b38b36] bg-[#b38b36] text-white"
                        : "border-gray-300 bg-white hover:border-[#b38b36]"
                    }`}
                  >
                    {seat}
                  </button>
                ))}
              </div>

              <div className="mt-6 flex flex-wrap justify-center gap-6 text-sm">
                <span className="flex items-center gap-2">
                  <span className="h-4 w-4 rounded border border-gray-300 bg-white" />
                  Available
                </span>

                <span className="flex items-center gap-2">
                  <span className="h-4 w-4 rounded bg-[#b38b36]" />
                  Selected
                </span>

                <span className="flex items-center gap-2">
                  <span className="h-4 w-4 rounded bg-red-100" />
                  Booked
                </span>
              </div>
            </>
          )}
        </section>

        {/* BOOKING SUMMARY */}

        <section className="rounded-2xl border border-[#e8dfcf] bg-white p-6">
          <h2 className="mb-5 text-xl font-bold">
            Booking Summary
          </h2>

          <div className="space-y-3 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-500">
                Movie
              </span>

              <span className="font-semibold">
                {movie.title}
              </span>
            </div>

            <div className="flex justify-between">
              <span className="text-gray-500">
                Date
              </span>

              <span className="font-semibold">
                {date || "-"}
              </span>
            </div>

            <div className="flex justify-between">
              <span className="text-gray-500">
                Showtime
              </span>

              <span className="font-semibold">
                {time || "-"}
              </span>
            </div>

            <div className="flex justify-between">
              <span className="text-gray-500">
                Seats
              </span>

              <span className="font-semibold">
                {selectedSeats.length > 0
                  ? selectedSeats.join(", ")
                  : "-"}
              </span>
            </div>
          </div>

          <button
            onClick={handleBooking}
            className="mt-7 w-full rounded-lg bg-black py-4 font-semibold text-white transition hover:bg-[#b38b36]"
          >
            Continue Booking
          </button>
        </section>

      </div>
    </main>
  );
}
