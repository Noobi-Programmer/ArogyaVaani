import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-lexend)", "sans-serif"],
        display: ["var(--font-jakarta)", "sans-serif"],
        tamil: ["var(--font-noto-tamil)", "sans-serif"],
      },
    },
  },
  plugins: [],
};
export default config;
