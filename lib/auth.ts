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
      // A person who hasn't finished joining gets a welcome; everyone else gets a plain reset.
      const r = await pool.query<{ onboarded_at: string | null; role: string }>("select onboarded_at, role from hq.members where user_id = $1", [user.id]).catch(() => null);
      const m = r?.rows[0];
      const first = user.name.split(" ")[0];
      if (m && !m.onboarded_at) {
        await sendSystemMail({
          to: user.email,
          subject: "Amir invited you to Standouta HQ",
          fromName: "Standouta HQ",
          text: `Hi ${first},\n\nAmir added you to Standouta HQ, where the team ${m.role === "manager" ? "plans the work, hands out prospects and tracks clients" : "works on prospects, tasks and clients"}. It works on your phone and computer.\n\nChoose your password with the button below, then HQ walks you through a two-minute setup.\n\nThe link works for 3 days. Ask Amir for a new one if it runs out.\n\nStandouta`,
          cta: { url, label: "Choose your password" },
        });
        return;
      }
      await sendSystemMail({
        to: user.email,
        subject: "Set your Standouta HQ password",
        text: `Hi ${first},\n\nUse the button below to choose a new password for Standouta HQ.\n\nThe link works for 3 days. If you didn't ask for this, ignore it.\n\nStandouta`,
        cta: { url, label: "Choose a password" },
      });
    },
  },
  session: { expiresIn: 60 * 60 * 24 * 30 },
  plugins: [admin(), nextCookies()],
});
