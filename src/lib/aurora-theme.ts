import { createUi, token } from "@stareezy-ui/tokens";

export const auroraUi = createUi({
  tokens: {
    aurora: {
      deepSpace: token("#080d12", "aurora-deep-space"),
      auroraGreen: token("#2dd4a7", "aurora-green"),
      starWhite: token("#e9f1ef", "aurora-star-white"),
      nebulaPurple: token("#a78bfa", "aurora-nebula-purple"),
      cosmicGray: token("#152029", "aurora-cosmic-gray"),
      // UI chrome tokens (not brand colors, but centralised here)
      surfaceDark: token("#0e161d", "aurora-surface-dark"),
      borderSubtle: token("#20303b", "aurora-border-subtle"),
      textMuted: token("#5e747c", "aurora-text-muted"),
      textSecondary: token("#93a8ad", "aurora-text-secondary"),
      errorRed: token("#ff5c72", "aurora-error-red"),
      errorRedBg: token("#2d1a1a", "aurora-error-red-bg"),
      warningAmber: token("#f59e0b", "aurora-warning-amber"),
      warningBg: token("#2d2200", "aurora-warning-bg"),
      successBg: token("#002d1a", "aurora-success-bg"),
      disabledGray: token("#444444", "aurora-disabled-gray"),
      lightBg: token("#e5e7eb", "aurora-light-bg"),
    },
  },
  defaultTheme: "dark",
});
