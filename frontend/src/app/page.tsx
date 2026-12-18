
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import axios from "axios";
import { useAuth } from "@/context/AuthContext";

const API_URL = "http://localhost:5000/api/movies";

// Presentation details not currently stored in MySQL
const movieDetails = [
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

const categories = ["All Movies", "Action", "Thriller", "Drama", "Comedy"];

interface Movie {
  id: number;
  title: string;
  language: string;
  release_year: number;
  genre: string;
  rating: string;
  image: string;
}

export default function Home() {
  const router = useRouter();

  const { user, loading: authLoading, logout } = useAuth();

  const [movies, setMovies] = useState<Movie[]>([]);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All Movies");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Logout customer
  
// Logout customer
const handleLogout = async () => {
  try {
    await logout();

    // Always open the normal password login page.
    router.replace("/login?mode=password");
    router.refresh();
  } catch (err) {
    console.error("Logout error:", err);

    // Still redirect to login if the logout request fails.
    router.replace("/login?mode=password");
    router.refresh();
  }
};


  // Retrieve movies from MySQL through Express API using Axios
  useEffect(() => {
    const getMovies = async () => {
      try {
        const response = await axios.get(API_URL);

        if (response.data.success) {
          const databaseMovies = response.data.movies;

          const updatedMovies = databaseMovies.map(
            (movie: {
              id: number;
              title: string;
              language: string;
              release_year: number;
            }) => {
              const details = movieDetails.find(
                (item) => item.id === movie.id
              );

              return {
                ...movie,
                genre: details?.genre || "General",
                rating: details?.rating || "N/A",
                image: details?.image || "",
              };
            }
          );

          setMovies(updatedMovies);
        } else {
          setError("Unable to retrieve movies.");
        }
      } catch (err) {
        console.error("Movie API Error:", err);
        setError("Unable to connect to CineBook server.");
      } finally {
        setLoading(false);
      }
    };

    getMovies();
  }, []);

  const filteredMovies = movies.filter((movie) => {
    const matchesSearch = movie.title
      .toLowerCase()
      .includes(search.toLowerCase());

    const matchesCategory =
      category === "All Movies" ||
      movie.genre.toLowerCase().includes(category.toLowerCase());

    return matchesSearch && matchesCategory;
  });

  return (
    <main className="min-h-screen bg-[#faf9f6] text-[#171717]">
      {/* NAVBAR */}
      <nav className="sticky top-0 z-50 border-b border-gray-200 bg-white/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5">
          <a href="#" className="text-2xl font-black tracking-tight">
            CINE<span className="text-[#c18b35]">BOOK.</span>
          </a>

          <div className="hidden items-center gap-9 text-sm font-medium text-gray-600 md:flex">
            <a href="#" className="text-[#c18b35]">
              Home
            </a>

            <a href="#movies" className="transition hover:text-[#c18b35]">
              Movies
            </a>

            <a href="#about" className="transition hover:text-[#c18b35]">
              About
            </a>

            <Link
              href="/my-bookings"
              className="transition-colors hover:text-[#c18b35]"
            >
              My Bookings
            </Link>
          </div>

          {/* AUTHENTICATION BUTTONS */}
          <div className="flex items-center gap-3">
            {authLoading ? (
              <span className="text-sm text-gray-400">
                Checking...
              </span>
            ) : user ? (
              <>
                <span className="hidden text-sm font-semibold text-gray-700 sm:block">
                  Hi, {user.name}
                </span>

                <button
                  onClick={handleLogout}
                  className="rounded-full bg-[#171717] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#c18b35]"
                >
                  Logout
                </button>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  className="rounded-full bg-[#171717] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#c18b35]"
                >
                  Sign In
                </Link>

                <Link
                  href="/register"
                  className="hidden rounded-full border border-[#c18b35] px-5 py-3 text-sm font-semibold text-[#171717] transition hover:bg-[#c18b35] hover:text-white sm:inline-flex"
                >
                  Create Account
                </Link>
              </>
            )}
          </div>
        </div>
      </nav>

      {/* HERO SECTION */}
      <section className="mx-auto max-w-7xl px-6 pb-16 pt-20">
        <div className="relative overflow-hidden rounded-[32px] bg-[#171717] px-8 py-16 text-white md:px-16 md:py-24">
          <div className="relative z-10 max-w-2xl">
            <span className="inline-flex rounded-full border border-[#d6a64c]/40 bg-[#d6a64c]/10 px-5 py-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#e9bc70]">
              Your entertainment destination
            </span>

            <h1 className="mt-8 text-5xl font-bold leading-tight md:text-7xl">
              Experience
              <br />
              Movies Like
              <br />
              <span className="text-[#d6a64c]">Never Before.</span>
            </h1>

            <p className="mt-7 max-w-lg text-base leading-8 text-gray-300">
              Discover the latest movies, choose your favourite seats
              and make every movie moment unforgettable.
            </p>

            <a
              href="#movies"
              className="mt-9 inline-flex items-center gap-3 rounded-full bg-[#d6a64c] px-8 py-4 font-bold text-black transition hover:bg-white"
            >
              Explore Movies <span>→</span>
            </a>
          </div>

          <div className="pointer-events-none absolute -right-20 -top-32 h-96 w-96 rounded-full bg-[#d6a64c]/10 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-40 right-20 h-96 w-96 rounded-full bg-white/5 blur-3xl" />
        </div>
      </section>

      {/* MOVIES SECTION */}
      <section id="movies" className="mx-auto max-w-7xl px-6 pb-24">
        <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div>
            <p className="text-sm font-bold uppercase tracking-[0.25em] text-[#c18b35]">
              Find your next favourite
            </p>

            <h2 className="mt-3 text-4xl font-bold tracking-tight">
              Now Showing
            </h2>

            <p className="mt-3 text-gray-500">
              Discover movies currently available for booking.
            </p>
          </div>

          <div className="relative w-full md:w-80">
            <span className="absolute left-5 top-1/2 -translate-y-1/2 text-gray-400">
              ⌕
            </span>

            <input
              type="text"
              placeholder="Search your movie..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-full border border-gray-200 bg-white py-4 pl-12 pr-5 text-sm outline-none transition focus:border-[#c18b35] focus:ring-2 focus:ring-[#c18b35]/10"
            />
          </div>
        </div>

        {/* CATEGORY FILTER */}
        <div className="mt-9 flex flex-wrap gap-3">
          {categories.map((item) => (
            <button
              key={item}
              onClick={() => setCategory(item)}
              className={`rounded-full px-6 py-3 text-sm font-semibold transition ${
                category === item
                  ? "bg-[#171717] text-white"
                  : "border border-gray-200 bg-white text-gray-600 hover:border-[#c18b35] hover:text-[#c18b35]"
              }`}
            >
              {item}
            </button>
          ))}
        </div>

        {/* MOVIE CARDS */}
        {loading ? (
          <div className="py-20 text-center">
            <p className="text-gray-500">Loading movies...</p>
          </div>
        ) : error ? (
          <div className="py-20 text-center">
            <h3 className="text-xl font-bold">Something went wrong</h3>
            <p className="mt-2 text-red-500">{error}</p>
          </div>
        ) : (
          <div className="mt-10 grid grid-cols-2 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {filteredMovies.map((movie) => (
              <article
                key={movie.id}
                className="group overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm transition duration-300 hover:-translate-y-2 hover:shadow-xl"
              >
                {/* POSTER */}
                <div className="relative aspect-[3/4] overflow-hidden bg-gradient-to-br from-[#292929] to-[#c18b35]">
                  {movie.image && (
                    <img
                      src={movie.image}
                      alt={`${movie.title} movie poster`}
                      loading="lazy"
                      className="absolute inset-0 h-full w-full object-cover transition duration-700 group-hover:scale-105"
                      onError={(e) => {
                        e.currentTarget.style.display = "none";
                      }}
                    />
                  )}

                  <span className="absolute left-3 top-3 rounded-full bg-white/95 px-3 py-1.5 text-xs font-bold text-gray-900 shadow">
                    {movie.language}
                  </span>

                  <span className="absolute bottom-3 right-3 rounded-full bg-black/75 px-3 py-1.5 text-xs font-semibold text-white">
                    ★ {movie.rating}
                  </span>
                </div>

                {/* MOVIE DETAILS */}
                <div className="p-4 md:p-5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-lg font-bold md:text-xl">
                      {movie.title}
                    </h3>

                    <span className="text-xs text-gray-400">
                      {movie.release_year}
                    </span>
                  </div>

                  <p className="mt-2 text-sm text-gray-500">
                    {movie.genre}
                  </p>

                  <button
  onClick={() => {
    if (!user) {
      router.push(`/login?redirect=/booking/${movie.id}`);
      return;
    }

    router.push(`/booking/${movie.id}`);
  }}
  className="mt-5 w-full rounded-xl bg-[#171717] py-3.5 text-sm font-semibold text-white transition hover:bg-[#c18b35]"
>
  Book Tickets →
</button>
                </div>
              </article>
            ))}
          </div>
        )}

        {!loading && !error && filteredMovies.length === 0 && (
          <div className="py-20 text-center">
            <h3 className="text-xl font-bold">No movies found</h3>
            <p className="mt-2 text-gray-500">
              Try searching for another movie.
            </p>
          </div>
        )}
      </section>

      {/* FOOTER */}
      <footer id="about" className="border-t border-gray-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-6 py-9 md:flex-row">
          <h2 className="text-xl font-black">
            CINE<span className="text-[#c18b35]">BOOK.</span>
          </h2>

          <p className="text-sm text-gray-500">
            Your movie. Your moment. © 2026 CineBook.
          </p>
        </div>
      </footer>
    </main>
  );
}
