
import express from "express";
import bcrypt from "bcryptjs";
import { getDB } from "../config/database.js";

const router = express.Router();

// إنشاء حساب مستخدم جديد
router.post("/register", async (req, res) => {
  try {
    const { username, password } = req.body;

    if (
      typeof username !== "string" ||
      typeof password !== "string"
    ) {
      return res.status(400).json({
        status: "error",
        message: "Username and password are required"
      });
    }

    const cleanUsername = username.trim().toLowerCase();

    if (cleanUsername.length < 3 || cleanUsername.length > 30) {
      return res.status(400).json({
        status: "error",
        message: "Username must be 3-30 characters"
      });
    }

    if (password.length < 8 || password.length > 128) {
      return res.status(400).json({
        status: "error",
        message: "Password must be 8-128 characters"
      });
    }

    const db = getDB();

    const existingAdmin = await db.collection("admins")
      .findOne({ username: cleanUsername });

    const existingUser = await db.collection("users")
      .findOne({ username: cleanUsername });

    if (existingAdmin || existingUser) {
      return res.status(409).json({
        status: "error",
        message: "Username already exists"
      });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    await db.collection("users").insertOne({
      username: cleanUsername,
      passwordHash,
      role: "user",
      createdAt: new Date()
    });

    res.status(201).json({
      status: "success",
      message: "Account created successfully"
    });

  } catch (error) {
    res.status(500).json({
      status: "error",
      message: "Registration failed"
    });
  }
});

// تسجيل الدخول
router.post("/login", async (req, res) => {
  try {
    const { username, password } = req.body;

    if (
      typeof username !== "string" ||
      typeof password !== "string" ||
      !username.trim() ||
      !password
    ) {
      return res.status(400).json({
        status: "error",
        message: "Username and password are required"
      });
    }

    const cleanUsername = username.trim().toLowerCase();
    const db = getDB();

    let account = await db.collection("admins")
      .findOne({ username: cleanUsername });

    let role = "admin";

    if (!account) {
      account = await db.collection("users")
        .findOne({ username: cleanUsername });

      role = "user";
    }

    if (
      !account ||
      !(await bcrypt.compare(password, account.passwordHash))
    ) {
      return res.status(401).json({
        status: "error",
        message: "Invalid username or password"
      });
    }

    req.session.regenerate((error) => {
      if (error) {
        return res.status(500).json({
          status: "error",
          message: "Login failed"
        });
      }

      req.session.account = {
        id: account._id.toString(),
        username: account.username,
        role
      };

      if (role === "admin") {
        req.session.admin = req.session.account;
      } else {
        req.session.user = req.session.account;
      }

      req.session.save((saveError) => {
        if (saveError) {
          return res.status(500).json({
            status: "error",
            message: "Session could not be saved"
          });
        }

        res.json({
          status: "success",
          message: "Login successful",
          account: req.session.account
        });
      });
    });

  } catch (error) {
    res.status(500).json({
      status: "error",
      message: "Login failed"
    });
  }
});

// معرفة الحساب الحالي
router.get("/me", (req, res) => {
  if (!req.session.account) {
    return res.status(401).json({
      status: "error",
      authenticated: false
    });
  }

  res.json({
    status: "success",
    authenticated: true,
    account: req.session.account
  });
});

// تسجيل الخروج
router.post("/logout", (req, res) => {
  req.session.destroy((error) => {
    if (error) {
      return res.status(500).json({
        status: "error",
        message: "Logout failed"
      });
    }

    res.clearCookie("khadija.sid");

    res.json({
      status: "success",
      message: "Logged out successfully"
    });
  });
});

export default router;
