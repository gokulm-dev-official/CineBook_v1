
const express = require("express");
const router = express.Router();

const db = require("../config/db");

// GET all movies
router.get("/", async (req, res) => {
  try {
    const [movies] = await db.query(
      "SELECT id, title, language, release_year FROM movies ORDER BY id"
    );

    res.status(200).json({
      success: true,
      movies: movies,
    });
  } catch (error) {
    console.error("Movies API Error:", error.message);

    res.status(500).json({
      success: false,
      message: "Failed to retrieve movies",
    });
  }
});

module.exports = router;
