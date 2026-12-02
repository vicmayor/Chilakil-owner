import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@prisma/client", "bcryptjs", "jose", "@simplewebauthn/server"],
  outputFileTracingIncludes: { "/concepto-2": ["./src/app/concepto-2/food-cost-demo.html"] },
  devIndicators: false,
};

export default nextConfig;
