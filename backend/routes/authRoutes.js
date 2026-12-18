
const jwt = require("jsonwebtoken");
const express = require("express");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const db = require("../config/db");

const {
  authenticateCustomer,
  authenticateAdmin,
} = require("../middleware/authMiddleware");

const {
  loginRateLimiter,
} = require("../middleware/rateLimitMiddleware");

const router = express.Router();

// ==========================================
// COOKIE CONFIGURATION
// ==========================================

const CUSTOMER_COOKIE = "cinebook_customer_token";
const ADMIN_COOKIE = "cinebook_admin_token";

const CUSTOMER_REFRESH_COOKIE = "cinebook_customer_refresh";
const ADMIN_REFRESH_COOKIE = "cinebook_admin_refresh";

const ACCESS_TOKEN_EXPIRY = "2m";
const REFRESH_TOKEN_EXPIRY = "7d";

const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/",
};

function setSessionCookie(res, token, role) {
  const cookieName =
    role === "admin" ? ADMIN_COOKIE : CUSTOMER_COOKIE;

  res.cookie(cookieName, token, {
    ...COOKIE_OPTIONS,
    maxAge: 24 * 60 * 60 * 1000,
  });
}

function clearSessionCookie(res, role) {
  const cookieName =
    role === "admin" ? ADMIN_COOKIE : CUSTOMER_COOKIE;

  res.clearCookie(cookieName, COOKIE_OPTIONS);
}

// ==========================================
// TOKEN CONFIGURATION
// ==========================================

function getRefreshCookieName(role) {
  return role === "admin"
    ? ADMIN_REFRESH_COOKIE
    : CUSTOMER_REFRESH_COOKIE;
}

function hashRefreshToken(token) {
  return crypto
    .createHash("sha256")
    .update(token)
    .digest("hex");
}

function createAccessToken(user) {
  return jwt.sign(
    {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    },
    process.env.ACCESS_TOKEN_SECRET,
    { expiresIn: ACCESS_TOKEN_EXPIRY }
  );
}

function createRefreshToken(user) {
  return jwt.sign(
    {
      id: user.id,
      type: "refresh",
      jti: crypto.randomUUID(),
    },
    process.env.REFRESH_TOKEN_SECRET,
    { expiresIn: REFRESH_TOKEN_EXPIRY }
  );
}

function setRefreshCookie(res, token, role) {
  res.cookie(getRefreshCookieName(role), token, {
    ...COOKIE_OPTIONS,
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

function clearRefreshCookie(res, role) {
  res.clearCookie(getRefreshCookieName(role), COOKIE_OPTIONS);
}

function hashEmailOtp(email, otp) {
  return crypto
    .createHmac("sha256", process.env.OTP_HASH_SECRET)
    .update(`${email}:${otp}`)
    .digest("hex");
}

// ==========================================
// PASSWORD LOGIN LOCKOUT CONFIGURATION
// ==========================================

const MAX_LOGIN_ATTEMPTS = 5;
const LOGIN_LOCK_SECONDS = 60;

async function getLoginLockStatus(email) {
  const [rows] = await db.execute(
    `SELECT
       failed_attempts,
       locked_until,
       CASE
         WHEN locked_until > NOW() THEN 1
         ELSE 0
       END AS is_locked,
       CASE
         WHEN locked_until > NOW()
         THEN TIMESTAMPDIFF(SECOND, NOW(), locked_until)
         ELSE 0
       END AS retry_seconds
     FROM login_attempts
     WHERE email = ?`,
    [email]
  );

  if (rows.length === 0) {
    return {
      locked: false,
      remainingAttempts: MAX_LOGIN_ATTEMPTS,
    };
  }

  const record = rows[0];

  if (Number(record.is_locked) === 1) {
    return {
      locked: true,
      retryAfterSeconds: Math.max(
        1,
        Number(record.retry_seconds)
      ),
      remainingAttempts: 0,
    };
  }

  return {
    locked: false,
    remainingAttempts: Math.max(
      0,
      MAX_LOGIN_ATTEMPTS - Number(record.failed_attempts)
    ),
  };
}

async function recordFailedLogin(email) {
  const connection = await db.getConnection();

  try {
    await connection.beginTransaction();

    await connection.execute(
      `INSERT IGNORE INTO login_attempts (email)
       VALUES (?)`,
      [email]
    );

    const [rows] = await connection.execute(
      `SELECT
         failed_attempts,
         locked_until,
         CASE
           WHEN locked_until > NOW() THEN 1
           ELSE 0
         END AS is_locked,
         CASE
           WHEN locked_until > NOW()
           THEN TIMESTAMPDIFF(SECOND, NOW(), locked_until)
           ELSE 0
         END AS retry_seconds
       FROM login_attempts
       WHERE email = ?
       FOR UPDATE`,
      [email]
    );

    const record = rows[0];

    if (Number(record.is_locked) === 1) {
      await connection.commit();

      return {
        locked: true,
        retryAfterSeconds: Math.max(
          1,
          Number(record.retry_seconds)
        ),
        remainingAttempts: 0,
      };
    }

    const previousAttempts =
      record.locked_until &&
      new Date(record.locked_until).getTime() <= Date.now()
        ? 0
        : Number(record.failed_attempts);

    const failedAttempts = previousAttempts + 1;
    const locked = failedAttempts >= MAX_LOGIN_ATTEMPTS;

    await connection.execute(
      `UPDATE login_attempts
       SET failed_attempts = ?,
           locked_until = ${
             locked
               ? "DATE_ADD(NOW(), INTERVAL 60 SECOND)"
               : "NULL"
           }
       WHERE email = ?`,
      [failedAttempts, email]
    );

    await connection.commit();

    return {
      locked,
      retryAfterSeconds: locked ? LOGIN_LOCK_SECONDS : 0,
      remainingAttempts: Math.max(
        0,
        MAX_LOGIN_ATTEMPTS - failedAttempts
      ),
    };
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

// ==========================================
// EMAIL OTP CONFIGURATION
// ==========================================

const OTP_EXPIRY_MINUTES = 5;
const OTP_RESEND_SECONDS = 60;
const OTP_MAX_VERIFY_ATTEMPTS = 5;

function normalizeEmail(email) {
  return String(email || "").trim().toLowerCase();
}

function createGmailTransporter() {
  const nodemailer = require("nodemailer");

  return nodemailer.createTransport({
    service: "gmail",
    auth: {
      user: process.env.GMAIL_USER,
      pass: process.env.GMAIL_APP_PASSWORD,
    },
  });
}

function escapeHtml(value) {
  return String(value || "").replace(
    /[&<>"']/g,
    (character) => {
      const entities = {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      };

      return entities[character];
    }
  );
}

async function sendLoginOtpEmail(email, name, otp) {
  const transporter = createGmailTransporter();

  await transporter.sendMail({
    from: `"CineBook" <${process.env.GMAIL_USER}>`,
    to: email,
    subject: "Your CineBook Login Verification Code",
    text: `Hello ${name || "Customer"}, your CineBook login OTP is ${otp}. It expires in ${OTP_EXPIRY_MINUTES} minutes. Do not share this code with anyone.`,
    html: `
      <div style="font-family:Arial,sans-serif;background:#f8f5ef;padding:30px;">
        <div style="max-width:480px;margin:auto;background:white;padding:30px;border-radius:14px;">
          <h2 style="color:#171717;">CineBook</h2>
          <p>Hello ${escapeHtml(name || "Customer")},</p>
          <p>Use the verification code below to log in to your CineBook account.</p>
          <div style="font-size:32px;font-weight:bold;letter-spacing:8px;color:#a77c2f;padding:20px 0;">
            ${otp}
          </div>
          <p>This code expires in ${OTP_EXPIRY_MINUTES} minutes.</p>
          <p style="color:#777;font-size:12px;">Never share this code with anyone.</p>
        </div>
      </div>
    `,
  });
}

// ==========================================
// REFRESH TOKEN DATABASE FUNCTIONS
// ==========================================

async function saveRefreshToken(userId, token) {
  const tokenHash = hashRefreshToken(token);

  const expiresAt = new Date(
    Date.now() + 7 * 24 * 60 * 60 * 1000
  );

  await db.execute(
    `INSERT INTO refresh_tokens
     (user_id, token_hash, expires_at)
     VALUES (?, ?, ?)`,
    [userId, tokenHash, expiresAt]
  );
}

async function createTokenSession(user, res) {
  const accessToken = createAccessToken(user);
  const refreshToken = createRefreshToken(user);

  await saveRefreshToken(user.id, refreshToken);

  setRefreshCookie(res, refreshToken, user.role);

  return accessToken;
}

function authenticateAccessToken(req, res, next) {
  const authHeader = req.headers.authorization;

  const token = authHeader?.startsWith("Bearer ")
    ? authHeader.split(" ")[1]
    : null;

  if (!token) {
    return res.status(401).json({
      success: false,
      message: "Access token is required.",
    });
  }

  try {
    req.user = jwt.verify(
      token,
      process.env.ACCESS_TOKEN_SECRET
    );

    next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: "Access token is invalid or expired. Refresh your token.",
    });
  }
}

// ==========================================
// CUSTOMER REGISTRATION
// ==========================================

router.post("/register", async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({
        success: false,
        message: "Name, email and password are required.",
      });
    }

    const cleanName = name.trim();
    const cleanEmail = normalizeEmail(email);

    if (
      !cleanName ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)
    ) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid name and email.",
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        success: false,
        message: "Password must contain at least 8 characters.",
      });
    }

    const [existingUsers] = await db.execute(
      "SELECT id FROM users WHERE email = ?",
      [cleanEmail]
    );

    if (existingUsers.length > 0) {
      return res.status(409).json({
        success: false,
        message: "Email is already registered.",
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const [result] = await db.execute(
      `INSERT INTO users (name, email, password_hash, role)
       VALUES (?, ?, ?, 'customer')`,
      [cleanName, cleanEmail, passwordHash]
    );

    return res.status(201).json({
      success: true,
      message: "Customer registered successfully.",
      user: {
        id: result.insertId,
        name: cleanName,
        email: cleanEmail,
        role: "customer",
      },
    });
  } catch (error) {
    console.error("Registration error:", error);

    return res.status(500).json({
      success: false,
      message: "Registration failed. Please try again.",
    });
  }
});

// ==========================================
// CUSTOMER PASSWORD LOGIN
// ==========================================

router.post("/login", loginRateLimiter, async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required.",
      });
    }

    const cleanEmail = normalizeEmail(email);

    const lockStatus = await getLoginLockStatus(cleanEmail);

    if (lockStatus.locked) {
      return res.status(429).json({
        success: false,
        locked: true,
        message: "Too many incorrect attempts. Please try again later.",
        retryAfterSeconds: lockStatus.retryAfterSeconds,
        remainingAttempts: 0,
      });
    }

    const [users] = await db.execute(
      "SELECT * FROM users WHERE email = ?",
      [cleanEmail]
    );

    if (users.length === 0 || users[0].role !== "customer") {
      const attempt = await recordFailedLogin(cleanEmail);

      if (attempt.locked) {
        return res.status(429).json({
          success: false,
          locked: true,
          message: "Too many incorrect attempts. Login locked for 1 minute.",
          retryAfterSeconds: attempt.retryAfterSeconds,
          remainingAttempts: 0,
        });
      }

      return res.status(401).json({
        success: false,
        message: "Invalid email or password.",
        remainingAttempts: attempt.remainingAttempts,
      });
    }

    const user = users[0];

    const isPasswordValid = await bcrypt.compare(
      password,
      user.password_hash
    );

    if (!isPasswordValid) {
      const attempt = await recordFailedLogin(cleanEmail);

      if (attempt.locked) {
        return res.status(429).json({
          success: false,
          locked: true,
          message: "Too many incorrect attempts. Login locked for 1 minute.",
          retryAfterSeconds: attempt.retryAfterSeconds,
          remainingAttempts: 0,
        });
      }

      return res.status(401).json({
        success: false,
        message: "Invalid email or password.",
        remainingAttempts: attempt.remainingAttempts,
      });
    }

    await db.execute(
      "DELETE FROM login_attempts WHERE email = ?",
      [cleanEmail]
    );

    const token = jwt.sign(
      {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
      process.env.JWT_SECRET,
      { expiresIn: "1d" }
    );

    setSessionCookie(res, token, "customer");

    return res.json({
      success: true,
      message: "Login successful.",
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    console.error("Login error:", error);

    return res.status(500).json({
      success: false,
      message: "Login failed. Please try again.",
    });
  }
});

// ==========================================
// REQUEST EMAIL OTP
// ==========================================

router.post("/request-otp", async (req, res) => {
  const email = normalizeEmail(req.body?.email);

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({
      success: false,
      message: "Please enter a valid email address.",
    });
  }

  if (
    !process.env.GMAIL_USER ||
    !process.env.GMAIL_APP_PASSWORD ||
    !process.env.OTP_HASH_SECRET
  ) {
    console.error("OTP configuration is missing.");

    return res.status(500).json({
      success: false,
      message: "Email OTP service is not configured.",
    });
  }

  try {
    const [users] = await db.execute(
      `SELECT id, name, email
       FROM users
       WHERE email = ? AND role = 'customer'`,
      [email]
    );

    if (users.length === 0) {
      return res.json({
        success: true,
        message: "If this email belongs to a customer account, an OTP will be sent.",
        expiresInSeconds: OTP_EXPIRY_MINUTES * 60,
        resendAfterSeconds: OTP_RESEND_SECONDS,
      });
    }

    const user = users[0];

    const otp = crypto.randomInt(100000, 1000000).toString();
    const otpHash = hashEmailOtp(email, otp);

    const connection = await db.getConnection();

    try {
      await connection.beginTransaction();

      await connection.execute(
        `INSERT IGNORE INTO email_login_otps (email)
         VALUES (?)`,
        [email]
      );

      const [otpRows] = await connection.execute(
        `SELECT
           last_sent_at,
           CASE
             WHEN last_sent_at IS NOT NULL
             THEN GREATEST(
               0,
               ${OTP_RESEND_SECONDS} -
               TIMESTAMPDIFF(SECOND, last_sent_at, NOW())
             )
             ELSE 0
           END AS wait_seconds
         FROM email_login_otps
         WHERE email = ?
         FOR UPDATE`,
        [email]
      );

      const waitSeconds = Number(otpRows[0].wait_seconds);

      if (waitSeconds > 0) {
        await connection.rollback();

        return res.status(429).json({
          success: false,
          message: "Please wait before requesting another OTP.",
          retryAfterSeconds: waitSeconds,
        });
      }

      await connection.execute(
        `UPDATE email_login_otps
         SET otp_hash = ?,
             expires_at = DATE_ADD(NOW(), INTERVAL 5 MINUTE),
             last_sent_at = NOW(),
             failed_attempts = 0
         WHERE email = ?`,
        [otpHash, email]
      );

      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }

    try {
      await sendLoginOtpEmail(email, user.name, otp);
    } catch (mailError) {
      console.error("OTP email sending error:", mailError);

      await db.execute(
        `DELETE FROM email_login_otps
         WHERE email = ? AND otp_hash = ?`,
        [email, otpHash]
      );

      return res.status(500).json({
        success: false,
        message: "Unable to send OTP email. Check Gmail SMTP configuration and try again.",
      });
    }

    return res.json({
      success: true,
      message: "OTP sent successfully to your registered email.",
      expiresInSeconds: OTP_EXPIRY_MINUTES * 60,
      resendAfterSeconds: OTP_RESEND_SECONDS,
    });
  } catch (error) {
    console.error("Request OTP error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to send OTP. Please try again.",
    });
  }
});

// ==========================================
// VERIFY EMAIL OTP
// ==========================================

router.post("/verify-otp", async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  const otp = String(req.body?.otp || "").trim();

  if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    !/^\d{6}$/.test(otp)
  ) {
    return res.status(400).json({
      success: false,
      message: "Enter a valid email and six-digit OTP.",
    });
  }

  if (!process.env.OTP_HASH_SECRET) {
    return res.status(500).json({
      success: false,
      message: "OTP verification is not configured.",
    });
  }

  const connection = await db.getConnection();

  let user;

  try {
    await connection.beginTransaction();

    const [otpRows] = await connection.execute(
      `SELECT
         otp_hash,
         expires_at,
         failed_attempts,
         CASE
           WHEN expires_at > NOW() THEN 1
           ELSE 0
         END AS is_valid
       FROM email_login_otps
       WHERE email = ?
       FOR UPDATE`,
      [email]
    );

    if (otpRows.length === 0) {
      await connection.rollback();

      return res.status(400).json({
        success: false,
        message: "OTP not found. Please request a new OTP.",
      });
    }

    const otpRecord = otpRows[0];

    if (Number(otpRecord.is_valid) !== 1) {
      await connection.execute(
        "DELETE FROM email_login_otps WHERE email = ?",
        [email]
      );

      await connection.commit();

      return res.status(400).json({
        success: false,
        message: "OTP has expired. Please request a new OTP.",
      });
    }

    if (
      Number(otpRecord.failed_attempts) >=
      OTP_MAX_VERIFY_ATTEMPTS
    ) {
      await connection.rollback();

      return res.status(429).json({
        success: false,
        message: "Too many incorrect OTP attempts. Request a new OTP.",
      });
    }

    const submittedHash = Buffer.from(
      hashEmailOtp(email, otp),
      "hex"
    );

    const storedHash = Buffer.from(
      otpRecord.otp_hash || "",
      "hex"
    );

    const isOtpValid =
      submittedHash.length === storedHash.length &&
      submittedHash.length === 32 &&
      crypto.timingSafeEqual(submittedHash, storedHash);

    if (!isOtpValid) {
      await connection.execute(
        `UPDATE email_login_otps
         SET failed_attempts = failed_attempts + 1
         WHERE email = ?`,
        [email]
      );

      const remainingAttempts = Math.max(
        0,
        OTP_MAX_VERIFY_ATTEMPTS -
          Number(otpRecord.failed_attempts) -
          1
      );

      await connection.commit();

      return res.status(400).json({
        success: false,
        message: "Incorrect OTP.",
        remainingAttempts,
      });
    }

    const [users] = await connection.execute(
      `SELECT id, name, email, role
       FROM users
       WHERE email = ? AND role = 'customer'`,
      [email]
    );

    if (users.length === 0) {
      await connection.execute(
        "DELETE FROM email_login_otps WHERE email = ?",
        [email]
      );

      await connection.commit();

      return res.status(401).json({
        success: false,
        message: "Customer account not found.",
      });
    }

    user = users[0];

    await connection.execute(
      "DELETE FROM email_login_otps WHERE email = ?",
      [email]
    );

    await connection.execute(
      "DELETE FROM login_attempts WHERE email = ?",
      [email]
    );

    await connection.commit();
  } catch (error) {
    await connection.rollback();

    console.error("Verify OTP database error:", error);

    return res.status(500).json({
      success: false,
      message: "OTP verification failed. Please try again.",
    });
  } finally {
    connection.release();
  }

  try {
    const token = jwt.sign(
      {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
      process.env.JWT_SECRET,
      { expiresIn: "1d" }
    );

    setSessionCookie(res, token, "customer");

    return res.json({
      success: true,
      message: "OTP verified. Login successful.",
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    console.error("OTP session creation error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to create login session.",
    });
  }
});

// ==========================================
// ADMIN PASSWORD LOGIN
// ==========================================

router.post("/admin-login", async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: "Admin email and password are required.",
      });
    }

    const cleanEmail = normalizeEmail(email);

    const [users] = await db.execute(
      "SELECT * FROM users WHERE email = ?",
      [cleanEmail]
    );

    if (users.length === 0) {
      return res.status(401).json({
        success: false,
        message: "Invalid admin email or password.",
      });
    }

    const user = users[0];

    if (user.role !== "admin") {
      return res.status(403).json({
        success: false,
        message: "Admin access only.",
      });
    }

    const isPasswordValid = await bcrypt.compare(
      password,
      user.password_hash
    );

    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: "Invalid admin email or password.",
      });
    }

    const token = jwt.sign(
      {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
      process.env.JWT_SECRET,
      { expiresIn: "1d" }
    );

    setSessionCookie(res, token, "admin");

    return res.json({
      success: true,
      message: "Admin login successful.",
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    console.error("Admin Login Error:", error);

    return res.status(500).json({
      success: false,
      message: "Admin login failed. Please try again.",
    });
  }
});

// ==========================================
// CUSTOMER TOKEN LOGIN
// ==========================================

router.post("/token-login", async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required.",
      });
    }

    const cleanEmail = normalizeEmail(email);

    const [users] = await db.execute(
      "SELECT * FROM users WHERE email = ?",
      [cleanEmail]
    );

    if (users.length === 0 || users[0].role !== "customer") {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password.",
      });
    }

    const user = users[0];

    const validPassword = await bcrypt.compare(
      password,
      user.password_hash
    );

    if (!validPassword) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password.",
      });
    }

    const accessToken = await createTokenSession(user, res);

    return res.json({
      success: true,
      message: "Token login successful.",
      accessToken,
      expiresIn: ACCESS_TOKEN_EXPIRY,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    console.error("Token login error:", error);

    return res.status(500).json({
      success: false,
      message: "Token login failed.",
    });
  }
});

// ==========================================
// ADMIN TOKEN LOGIN
// ==========================================

router.post("/token-admin-login", async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: "Admin email and password are required.",
      });
    }

    const cleanEmail = normalizeEmail(email);

    const [users] = await db.execute(
      "SELECT * FROM users WHERE email = ?",
      [cleanEmail]
    );

    if (users.length === 0 || users[0].role !== "admin") {
      return res.status(401).json({
        success: false,
        message: "Invalid admin email or password.",
      });
    }

    const user = users[0];

    const validPassword = await bcrypt.compare(
      password,
      user.password_hash
    );

    if (!validPassword) {
      return res.status(401).json({
        success: false,
        message: "Invalid admin email or password.",
      });
    }

    const accessToken = await createTokenSession(user, res);

    return res.json({
      success: true,
      message: "Admin token login successful.",
      accessToken,
      expiresIn: ACCESS_TOKEN_EXPIRY,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    console.error("Admin token login error:", error);

    return res.status(500).json({
      success: false,
      message: "Admin token login failed.",
    });
  }
});

// ==========================================
// REFRESH TOKEN HANDLER
// ==========================================

async function refreshSession(req, res, role) {
  const refreshCookie = getRefreshCookieName(role);
  const refreshToken = req.cookies?.[refreshCookie];

  if (!refreshToken) {
    return res.status(401).json({
      success: false,
      message: "Refresh token is missing. Please login again.",
    });
  }

  let decoded;

  try {
    decoded = jwt.verify(
      refreshToken,
      process.env.REFRESH_TOKEN_SECRET
    );

    if (decoded.type !== "refresh") {
      throw new Error("Invalid refresh token type.");
    }
  } catch (error) {
    clearRefreshCookie(res, role);

    return res.status(401).json({
      success: false,
      message: "Refresh token is invalid or expired. Please login again.",
    });
  }

  const oldHash = hashRefreshToken(refreshToken);
  let connection;

  try {
    connection = await db.getConnection();

    await connection.beginTransaction();

    const [tokens] = await connection.execute(
      `SELECT id, user_id
       FROM refresh_tokens
       WHERE user_id = ?
         AND token_hash = ?
         AND revoked_at IS NULL
         AND expires_at > NOW()
       FOR UPDATE`,
      [decoded.id, oldHash]
    );

    if (tokens.length === 0) {
      await connection.rollback();

      clearRefreshCookie(res, role);

      return res.status(401).json({
        success: false,
        message: "Refresh token has already been used or revoked.",
      });
    }

    const [users] = await connection.execute(
      `SELECT id, name, email, role
       FROM users
       WHERE id = ?`,
      [decoded.id]
    );

    if (users.length === 0 || users[0].role !== role) {
      await connection.rollback();

      clearRefreshCookie(res, role);

      return res.status(403).json({
        success: false,
        message: "This refresh token does not belong to this session type.",
      });
    }

    const user = users[0];

    await connection.execute(
      `UPDATE refresh_tokens
       SET revoked_at = NOW()
       WHERE id = ?`,
      [tokens[0].id]
    );

    const accessToken = createAccessToken(user);
    const newRefreshToken = createRefreshToken(user);
    const newHash = hashRefreshToken(newRefreshToken);

    const expiresAt = new Date(
      Date.now() + 7 * 24 * 60 * 60 * 1000
    );

    await connection.execute(
      `INSERT INTO refresh_tokens
       (user_id, token_hash, expires_at)
       VALUES (?, ?, ?)`,
      [user.id, newHash, expiresAt]
    );

    await connection.commit();

    setRefreshCookie(res, newRefreshToken, role);

    return res.json({
      success: true,
      message: "Access token refreshed successfully.",
      accessToken,
      expiresIn: ACCESS_TOKEN_EXPIRY,
    });
  } catch (error) {
    if (connection) {
      await connection.rollback();
    }

    console.error("Refresh token error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to refresh token.",
    });
  } finally {
    if (connection) {
      connection.release();
    }
  }
}

// Customer refresh endpoint
router.post("/refresh", (req, res) => {
  return refreshSession(req, res, "customer");
});

// Explicit customer refresh endpoint
router.post("/customer-refresh", (req, res) => {
  return refreshSession(req, res, "customer");
});

// Admin refresh endpoint
router.post("/admin-refresh", (req, res) => {
  return refreshSession(req, res, "admin");
});

// ==========================================
// PROTECTED TOKEN TEST ROUTE
// ==========================================

router.get(
  "/token-me",
  authenticateAccessToken,
  (req, res) => {
    return res.json({
      success: true,
      message: "Access token verified successfully.",
      user: req.user,
    });
  }
);

// ==========================================
// TOKEN LOGOUT HANDLER
// ==========================================

async function logoutTokenSession(req, res, role) {
  try {
    const refreshCookie = getRefreshCookieName(role);
    const refreshToken = req.cookies?.[refreshCookie];

    if (refreshToken) {
      const tokenHash = hashRefreshToken(refreshToken);

      await db.execute(
        `UPDATE refresh_tokens
         SET revoked_at = NOW()
         WHERE token_hash = ?
           AND revoked_at IS NULL`,
        [tokenHash]
      );
    }

    clearRefreshCookie(res, role);

    return res.json({
      success: true,
      message: "Token session logged out successfully.",
    });
  } catch (error) {
    console.error("Token logout error:", error);

    return res.status(500).json({
      success: false,
      message: "Logout failed.",
    });
  }
}

// Customer token logout
router.post("/token-logout", (req, res) => {
  return logoutTokenSession(req, res, "customer");
});

// Admin token logout
router.post("/token-admin-logout", (req, res) => {
  return logoutTokenSession(req, res, "admin");
});

// ==========================================
// CUSTOMER SESSION CHECK
// ==========================================

router.get("/me", authenticateCustomer, (req, res) => {
  return res.json({
    success: true,
    user: {
      id: req.user.id,
      name: req.user.name,
      email: req.user.email,
      role: req.user.role,
    },
  });
});

// ==========================================
// ADMIN SESSION CHECK
// ==========================================

router.get("/admin-me", authenticateAdmin, (req, res) => {
  return res.json({
    success: true,
    user: {
      id: req.user.id,
      name: req.user.name,
      email: req.user.email,
      role: req.user.role,
    },
  });
});

// ==========================================
// CUSTOMER LOGOUT
// ==========================================

router.post("/logout", (req, res) => {
  clearSessionCookie(res, "customer");

  return res.json({
    success: true,
    message: "Customer logout successful.",
  });
});

// ==========================================
// ADMIN LOGOUT
// ==========================================

router.post("/admin-logout", (req, res) => {
  clearSessionCookie(res, "admin");

  return res.json({
    success: true,
    message: "Admin logout successful.",
  });
});

module.exports = router;
