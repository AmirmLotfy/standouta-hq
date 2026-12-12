import { betterAuth } from "better-auth";
import { admin } from "better-auth/plugins";
import { nextCookies } from "better-auth/next-js";
import { pool } from "@/lib/db";
import { sendSystemMail } from "@/lib/mail";

export const auth = betterAuth({
  database: pool,
  baseURL: process.env.NEXT_PUBLIC_SITE_URL,
  secret: process.env.BETTER_AUTH_SECRET,
  emailAndPassword: {
    enabled: true,
    disableSignUp: true,            // only Amir adds people, from the Team page
    minPasswordLength: 10,
    resetPasswordTokenExpiresIn: 60 * 60 * 72, // invite links last 3 days
    sendResetPassword: async ({ user, url }) => {
      await sendSystemMail({
        to: user.email,
        subject: "Set your Standouta HQ password",
        text: `Hi ${user.name.split(" ")[0]},\n\nUse this link to choose your password for Standouta HQ:\n${url}\n\nThe link works for 3 days. If you didn't expect this, ignore it.\n\nStandouta`,
      });
    },
  },
  session: { expiresIn: 60 * 60 * 24 * 30 },
  plugins: [admin(), nextCookies()],
});
