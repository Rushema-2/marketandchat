const express = require("express");
const router = express.Router();

const {
    registerUser,
    loginUser,
    googleLogin
} = require("../controllers/authController");

const User = require("../models/User");
const authMiddleware = require("../middleware/authMiddleware");

router.post("/register", registerUser);
router.post("/login", loginUser);
router.post("/google", googleLogin);

router.get("/me", authMiddleware, async (req, res) => {
    try {
        const user = await User.findById(req.user.userId)
            .select("firstName lastName email phone role isVerifiedSeller");

        if (!user) {
            return res.status(404).json({
                message: "User account not found"
            });
        }

        return res.status(200).json({
            message: "Authenticated successfully",
            user: {
                id: user._id,
                firstName: user.firstName,
                lastName: user.lastName,
                email: user.email,
                phone: user.phone,
                role: user.role || "user",
                isVerifiedSeller: Boolean(user.isVerifiedSeller)
            }
        });
    } catch (error) {
        console.error("Get current user error:", error);

        return res.status(500).json({
            message: "Could not verify your account"
        });
    }
});

module.exports = router;
