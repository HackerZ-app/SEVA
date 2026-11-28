/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: [
          "Inter",
          "'Noto Sans Telugu'",
          "'Noto Sans Devanagari'",
          "system-ui",
          "sans-serif",
        ],
      },
      colors: {
        civic: {
          navy: "#0f172a",
          slate: "#1e293b",
          emerald: "#059669",
          amber: "#d97706",
        },
      },
    },
  },
  plugins: [],
};
