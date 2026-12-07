// Spark — пресет Tailwind. Подключение: presets: [require("./docs/design/tailwind.preset.js")]
// Значения берутся из CSS-переменных tokens.css, поэтому тёмная тема работает без dark:-классов.
/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        bg: "var(--color-bg)",
        surface: { DEFAULT: "var(--color-surface)", muted: "var(--color-surface-muted)" },
        border: { DEFAULT: "var(--color-border)", strong: "var(--color-border-strong)" },
        text: { DEFAULT: "var(--color-text)", muted: "var(--color-text-muted)", "on-primary": "var(--color-text-on-primary)" },
        primary: { DEFAULT: "var(--color-primary)", hover: "var(--color-primary-hover)" },
        accent: "var(--color-accent)",
        danger: "var(--color-danger)",
        success: "var(--color-success)",
        warning: { bg: "var(--color-warning-bg)", border: "var(--color-warning-border)" },
        cat: {
          adopt: { bg: "var(--cat-adopt-bg)", text: "var(--cat-adopt-text)", border: "var(--cat-adopt-border)" },
          ych: { bg: "var(--cat-ych-bg)", text: "var(--cat-ych-text)", border: "var(--cat-ych-border)" },
          commission: { bg: "var(--cat-commission-bg)", text: "var(--cat-commission-text)", border: "var(--cat-commission-border)" },
        },
      },
      fontFamily: {
        display: ["Young Serif", "Georgia", "serif"], // только логотип
        sans: ["Heebo", "Arial", "sans-serif"],
        numeric: ["Inter", "Arial", "sans-serif"], // суммы и таймеры, вместе с tabular-nums
      },
      fontSize: {
        // [размер, высота строки]
        caption: ["12px", "17px"],
        sm: ["13px", "18px"],
        base: ["14px", "20px"],
        lg: ["16px", "22px"],
        xl: ["18px", "25px"],
        "display-sm": ["22px", "28px"],
        "display-md": ["28px", "34px"],
        "display-lg": ["34px", "42px"],
      },
      borderRadius: {
        badge: "var(--radius-badge)",
        input: "var(--radius-input)",
        button: "var(--radius-button)",
        card: "var(--radius-card)",
        panel: "var(--radius-panel)",
      },
      boxShadow: { popover: "var(--shadow-popover)" },
      backgroundImage: { placeholder: "var(--gradient-placeholder)" },
      maxWidth: { container: "var(--container-max)" },
      height: { header: "var(--header-height)" },
    },
  },
};
