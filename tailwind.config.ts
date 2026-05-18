import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Centralized so React Native can mirror the same palette later.
        brand: {
          ok: "#10b981",
          warn: "#f59e0b",
          bad: "#ef4444",
          accent: "#06b6d4",
        },
      },
    },
  },
  plugins: [],
};

export default config;
