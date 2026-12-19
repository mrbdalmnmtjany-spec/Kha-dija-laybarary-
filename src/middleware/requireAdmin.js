export function requireAdmin(req, res, next) {
  if (!req.session || !req.session.admin) {
    return res.status(401).json({
      status: "error",
      message: "Unauthorized. Admin login required."
    });
  }

  next();
}
