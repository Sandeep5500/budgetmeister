import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        space: {
          void: "#05030f",
          deep: "#0a0720",
          nebula: "#1a0f3a",
          cosmos: "#2d1b5e",
          aurora: "#5b3df5",
        },
        neon: {
          pink: "#ff4fd8",
          cyan: "#4fe3ff",
          violet: "#a780ff",
          lime: "#9fff5b",
          amber: "#ffb84f",
          rose: "#ff6b8a",
        },
      },
      fontFamily: {
        display: ["Space Grotesk", "ui-sans-serif", "system-ui"],
        mono: ["JetBrains Mono", "ui-monospace", "monospace"],
      },
      boxShadow: {
        glow: "0 0 24px rgba(167, 128, 255, 0.45)",
        "glow-cyan": "0 0 24px rgba(79, 227, 255, 0.45)",
        "glow-pink": "0 0 24px rgba(255, 79, 216, 0.45)",
      },
      animation: {
        twinkle: "twinkle 4s ease-in-out infinite",
        float: "float 8s ease-in-out infinite",
        orbit: "orbit 24s linear infinite",
      },
      keyframes: {
        twinkle: {
          "0%, 100%": { opacity: "0.2" },
          "50%": { opacity: "1" },
        },
        float: {
          "0%, 100%": { transform: "translateY(0px)" },
          "50%": { transform: "translateY(-12px)" },
        },
        orbit: {
          "0%": { transform: "rotate(0deg) translateX(40px) rotate(0deg)" },
          "100%": { transform: "rotate(360deg) translateX(40px) rotate(-360deg)" },
        },
      },
    },
  },
  plugins: [],
};

export default config;
