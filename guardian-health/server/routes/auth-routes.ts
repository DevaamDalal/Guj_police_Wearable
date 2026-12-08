import { Hono } from "hono";
import {
    loginController,
    logoutController,
    meController,
    sendOtpController,
    verifyFirebaseTokenController,
    verifyResetOtpController,
    resetPasswordController,
    addMemberController,
    registerController,
    updateProfileController,
    getProfileController,
    completeInviteController
} from "../controllers/auth-controller";
import { requireAuth } from "../middleware/auth";

import { rateLimit } from "../middleware/rate-limit";
const authRoutes = new Hono();

const authRateLimit = rateLimit(10, 60000); // 10 requests per minute

authRoutes.post("/login", authRateLimit, loginController);
authRoutes.get("/me", requireAuth, meController);
authRoutes.post("/logout", logoutController);

// New mobile app & OTP authentication routes
authRoutes.post("/send-otp", authRateLimit, sendOtpController);
authRoutes.post("/verify-otp", authRateLimit, loginController); // loginController handles both OTP and password login
authRoutes.post("/verify-firebase-token", authRateLimit, verifyFirebaseTokenController);
authRoutes.post("/verify-reset-otp", authRateLimit, verifyResetOtpController);
authRoutes.post("/reset-password", authRateLimit, resetPasswordController);
authRoutes.post("/add-member", authRateLimit, requireAuth, addMemberController);
authRoutes.post("/register", authRateLimit, registerController);
authRoutes.post("/update-profile", requireAuth, updateProfileController);
authRoutes.get("/profile", requireAuth, getProfileController);
authRoutes.post("/complete-invite", authRateLimit, completeInviteController);

export default authRoutes;
