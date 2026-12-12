import type { NextConfig } from "next";
const config: NextConfig = {
  serverExternalPackages: ["imapflow", "nodemailer", "mailparser"],
};
export default config;
