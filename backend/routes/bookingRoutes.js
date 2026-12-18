
const express = require("express");
const router = express.Router();
const crypto = require("crypto");

const db = require("../config/db");

const {
  authenticateCustomer,
  authenticateAdmin,
} = require("../middleware/authMiddleware");

const validSeats = [
  "A1", "A2", "A3", "A4", "A5",
  "B1", "B2", "B3", "B4", "B5",
  "C1", "C2", "C3", "C4", "C5",
  "D1", "D2", "D3", "D4", "D5",
];

// ==========================================
// INDIAN DATE AND TIME HELPERS
// ==========================================

function getIndiaDateTime() {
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
    minutes: Number(values.hour) * 60 + Number(values.minute),
  };
}

function convertShowTimeToMinutes(showTime) {
  const [time, period] = showTime.trim().split(/\s+/);

  let [hours, minutes] = time.split(":").map(Number);

  if (period?.toUpperCase() === "PM" && hours !== 12) {
    hours += 12;
  }

  if (period?.toUpperCase() === "AM" && hours === 12) {
    hours = 0;
  }

  return hours * 60 + minutes;
}

function isPastShow(showDate, showTime) {
  const current = getIndiaDateTime();

  if (showDate < current.date) {
    return true;
  }

  if (showDate > current.date) {
    return false;
  }

  return convertShowTimeToMinutes(showTime) <= current.minutes;
}

// ==========================================
// GET: RETRIEVE BOOKED SEATS
// ==========================================

router.get("/show/:showId", async (req, res) => {
  try {
    const showId = Number(req.params.showId);

    if (!Number.isInteger(showId) || showId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid show ID",
      });
    }

    const [bookings] = await db.query(
      `SELECT seat_number
       FROM bookings
       WHERE show_id = ?
       AND status = 'BOOKED'`,
      [showId]
    );

    res.status(200).json({
      success: true,
      bookedSeats: bookings.map(
        (booking) => booking.seat_number
      ),
    });
  } catch (error) {
    console.error("Booked Seats API Error:", error.message);

    res.status(500).json({
      success: false,
      message: "Failed to retrieve booked seats",
    });
  }
});

// ==========================================
// POST: CREATE CUSTOMER BOOKING
// ==========================================

router.post("/", authenticateCustomer, async (req, res) => {
  const { showId, seats } = req.body;

  if (
    !Number.isInteger(Number(showId)) ||
    Number(showId) <= 0 ||
    !Array.isArray(seats) ||
    seats.length === 0 ||
    !seats.every((seat) => validSeats.includes(seat)) ||
    new Set(seats).size !== seats.length
  ) {
    return res.status(400).json({
      success: false,
      message: "Please provide valid booking details",
    });
  }

  let connection;

  try {
    connection = await db.getConnection();

    await connection.beginTransaction();

    const [shows] = await connection.query(
      `SELECT
        id,
        DATE_FORMAT(show_date, '%Y-%m-%d') AS show_date,
        show_time
       FROM shows
       WHERE id = ?
       FOR UPDATE`,
      [Number(showId)]
    );

    if (shows.length === 0) {
      await connection.rollback();

      return res.status(404).json({
        success: false,
        message: "Show not found",
      });
    }

    const selectedShow = shows[0];

    if (
      isPastShow(
        selectedShow.show_date,
        selectedShow.show_time
      )
    ) {
      await connection.rollback();

      return res.status(400).json({
        success: false,
        message:
          "This show has already started or ended. Please select an upcoming show.",
      });
    }

    const bookingCodes = [];

    for (const seat of seats) {
      const bookingCode =
        "CB-" +
        crypto.randomBytes(6).toString("hex").toUpperCase();

      await connection.query(
        `INSERT INTO bookings
         (show_id, customer_name, customer_email, seat_number, booking_code)
         VALUES (?, ?, ?, ?, ?)`,
        [
          Number(showId),
          req.user.name,
          req.user.email,
          seat,
          bookingCode,
        ]
      );

      bookingCodes.push({
        seat,
        bookingCode,
      });
    }

    await connection.commit();

    res.status(201).json({
      success: true,
      message: "Booking successful!",
      booking: {
        showId: Number(showId),
        customerName: req.user.name,
        customerEmail: req.user.email,
        seats,
        bookingCodes,
      },
    });
  } catch (error) {
    if (connection) {
      await connection.rollback();
    }

    console.error("Booking API Error:", error.message);

    if (error.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        success: false,
        message: "One or more selected seats are already booked.",
      });
    }

    res.status(500).json({
      success: false,
      message: "Booking failed. Please try again.",
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
});

// ==========================================
// PATCH: CANCEL CUSTOMER BOOKING
// ==========================================

router.patch(
  "/:bookingCode/cancel",
  authenticateCustomer,
  async (req, res) => {
    try {
      const { bookingCode } = req.params;

      if (!bookingCode) {
        return res.status(400).json({
          success: false,
          message: "Booking code is required.",
        });
      }

      const [result] = await db.query(
        `UPDATE bookings
         SET status = 'CANCELLED'
         WHERE booking_code = ?
         AND customer_email = ?
         AND status = 'BOOKED'`,
        [bookingCode, req.user.email]
      );

      if (result.affectedRows === 0) {
        return res.status(404).json({
          success: false,
          message: "Booking not found or already cancelled.",
        });
      }

      res.status(200).json({
        success: true,
        message: "Booking cancelled successfully!",
      });
    } catch (error) {
      console.error("Cancellation API Error:", error.message);

      res.status(500).json({
        success: false,
        message: "Failed to cancel booking",
      });
    }
  }
);

// ==========================================
// GET: CUSTOMER BOOKINGS
// ==========================================

router.get(
  "/my-bookings",
  authenticateCustomer,
  async (req, res) => {
    try {
      const [bookings] = await db.query(
        `SELECT
          b.id,
          b.booking_code,
          b.customer_name,
          b.customer_email,
          b.seat_number,
          b.status,
          DATE_FORMAT(s.show_date, '%Y-%m-%d') AS show_date,
          s.show_time,
          m.title AS movie_title
         FROM bookings b
         JOIN shows s ON b.show_id = s.id
         JOIN movies m ON s.movie_id = m.id
         WHERE b.customer_email = ?
         ORDER BY b.created_at DESC`,
        [req.user.email]
      );

      res.status(200).json({
        success: true,
        bookings,
      });
    } catch (error) {
      console.error("Customer Bookings API Error:", error.message);

      res.status(500).json({
        success: false,
        message: "Failed to retrieve customer bookings",
      });
    }
  }
);

// ==========================================
// GET: ADMIN ALL BOOKINGS
// ==========================================

router.get(
  "/admin/all",
  authenticateAdmin,
  async (req, res) => {
    try {
      const [bookings] = await db.query(
        `SELECT
          b.id,
          b.booking_code,
          b.customer_name,
          b.customer_email,
          b.seat_number,
          b.status,
          DATE_FORMAT(s.show_date, '%Y-%m-%d') AS show_date,
          s.show_time,
          m.title AS movie_title
         FROM bookings b
         JOIN shows s ON b.show_id = s.id
         JOIN movies m ON s.movie_id = m.id
         ORDER BY b.created_at DESC`
      );

      res.status(200).json({
        success: true,
        bookings,
      });
    } catch (error) {
      console.error("Admin Bookings API Error:", error.message);

      res.status(500).json({
        success: false,
        message: "Failed to retrieve all bookings",
      });
    }
  }
);

// ==========================================
// GET: ADMIN DASHBOARD
// ==========================================

router.get(
  "/admin/dashboard",
  authenticateAdmin,
  async (req, res) => {
    try {
      const [rows] = await db.query(
        `SELECT
          s.id AS show_id,
          s.movie_id,
          m.title AS movie_title,
          DATE_FORMAT(s.show_date, '%Y-%m-%d') AS show_date,
          s.show_time,
          b.id AS booking_id,
          b.booking_code,
          b.customer_name,
          b.customer_email,
          b.seat_number,
          b.status
         FROM shows s
         JOIN movies m ON s.movie_id = m.id
         LEFT JOIN bookings b
           ON s.id = b.show_id
           AND b.status = 'BOOKED'
         ORDER BY s.show_date ASC, s.show_time ASC, s.id ASC`
      );

      const showMap = new Map();

      for (const row of rows) {
        if (!showMap.has(row.show_id)) {
          showMap.set(row.show_id, {
            show_id: row.show_id,
            movie_id: row.movie_id,
            movie_title: row.movie_title,
            show_date: row.show_date,
            show_time: row.show_time,
            bookings: [],
          });
        }

        if (row.booking_id !== null) {
          showMap.get(row.show_id).bookings.push({
            id: row.booking_id,
            booking_code: row.booking_code,
            customer_name: row.customer_name,
            customer_email: row.customer_email,
            seat_number: row.seat_number,
            status: row.status,
          });
        }
      }

      res.status(200).json({
        success: true,
        shows: Array.from(showMap.values()),
      });
    } catch (error) {
      console.error("Admin Dashboard API Error:", error);

      res.status(500).json({
        success: false,
        message: "Failed to load admin dashboard.",
      });
    }
  }
);

module.exports = router;
