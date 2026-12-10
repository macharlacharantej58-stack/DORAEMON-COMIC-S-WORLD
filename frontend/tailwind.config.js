/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        navy: "#071a3f",
        royal: "#165DFF",
        sky: "#5BC0FF",
        ice: "#EAF5FF",
      },
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui"],
        display: ["Manrope", "Inter", "sans-serif"],
      },
      boxShadow: {
        glow: "0 20px 70px rgba(22,93,255,.24)",
      },
    },
  },
  plugins: [],
};

