
const express = require("express");
const router = express.Router();

const db = require("../config/db");

// Get shows for a particular movie
router.get("/:movieId", async (req, res) => {
  try {
    const movieId = Number(req.params.movieId);

    if (!Number.isInteger(movieId) || movieId <= 0) {
      return res.status(400).json({
        success: false,
        message: "Invalid movie ID",
      });
    }

    const [shows] = await db.query(
      `SELECT
        id,
        movie_id,
        DATE_FORMAT(show_date, '%Y-%m-%d') AS show_date,
        show_time
       FROM shows
       WHERE movie_id = ?
       AND show_date >= CURDATE()
       ORDER BY show_date, id`,
      [movieId]
    );

    res.status(200).json({
      success: true,
      shows,
    });
  } catch (error) {
    console.error("Shows API Error:", error.message);

    res.status(500).json({
      success: false,
      message: "Failed to retrieve shows",
    });
  }
});

module.exports = router;
