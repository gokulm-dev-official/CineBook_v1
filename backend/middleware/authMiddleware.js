
const jwt = require("jsonwebtoken");

// Customer authentication
function authenticateCustomer(req, res, next) {
  const token =
    req.cookies?.cinebook_customer_token ||
    req.cookies?.cinebook_token; // Temporary backward compatibility

  if (!token) {
    return res.status(401).json({
      success: false,
      message: "Please login first.",
    });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    if (decoded.role !== "customer") {
      return res.status(403).json({
        success: false,
        message: "Customer access only.",
      });
    }

    req.user = decoded;
    next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: "Invalid or expired customer session. Please login again.",
    });
  }
}

// Admin authentication
function authenticateAdmin(req, res, next) {
  const token =
    req.cookies?.cinebook_admin_token ||
    req.cookies?.cinebook_token; // Temporary backward compatibility

  if (!token) {
    return res.status(401).json({
      success: false,
      message: "Admin login required.",
    });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    if (decoded.role !== "admin") {
      return res.status(403).json({
        success: false,
        message: "Admin access only.",
      });
    }

    req.user = decoded;
    next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: "Invalid or expired admin session. Please login again.",
    });
  }
}

// Existing middleware retained temporarily for routes not yet migrated.
function authenticateToken(req, res, next) {
  const token = req.cookies?.cinebook_token;

  if (!token) {
    return res.status(401).json({
      success: false,
      message: "Please login first.",
    });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded;
    next();
  } catch (error) {
    return res.status(401).json({
      success: false,
      message: "Invalid or expired session. Please login again.",
    });
  }
}

function requireAdmin(req, res, next) {
  if (req.user?.role !== "admin") {
    return res.status(403).json({
      success: false,
      message: "Admin access only.",
    });
  }

  next();
}

module.exports = {
  authenticateToken,
  authenticateCustomer,
  authenticateAdmin,
  requireAdmin,
};
