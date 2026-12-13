/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: {
          50: "#f4f6f8",
          100: "#e4e9ef",
          200: "#c5d0dc",
          300: "#9aabbc",
          400: "#6d8299",
          500: "#51667d",
          600: "#3f5164",
          700: "#344353",
          800: "#2d3946",
          900: "#1a222c",
          950: "#0f141a",
        },
        accent: {
          DEFAULT: "#1f8a70",
          dim: "#176b57",
          soft: "#d8f3eb",
        },
      },
      fontFamily: {
        display: ['"IBM Plex Sans"', "Segoe UI", "sans-serif"],
        mono: ['"IBM Plex Mono"', "ui-monospace", "monospace"],
      },
    },
  },
  plugins: [],
};
