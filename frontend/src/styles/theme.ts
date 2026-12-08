import { MuscleGroup } from "../types/trainingSheet";

export type { MuscleGroup };

/** Tema resolvido (o que está na tela). */
export type ThemeMode = "light" | "dark";
/** Preferência do Perfil: "system" segue o aparelho. */
export type ThemePreference = ThemeMode | "system";

export interface AppTheme {
  mode: ThemeMode;
  colors: {
    primary: string;
    primaryDark: string;
    primaryStrong: string;
    /** Destaque em texto/ícone sobre o fundo (Oliva no claro, limão no escuro). */
    primaryText: string;
    primaryContainer: string;
    primaryGradient: string;
    surface: string;
    surfaceElevated: string;
    background: string;
    onPrimary: string;
    onSurface: string;
    onSurfaceMuted: string;
    onBackground: string;
    onBackgroundMuted: string;
    onBackgroundSubtle: string;
    glassOverlay: string;
    outline: string;
    outlineVariant: string;
    border: string;
    borderAlpha: string;
    error: string;
    errorContainer: string;
    success: string;
    successContainer: string;
    warning: string;
    destructive: string;
    muscleGroups: Record<MuscleGroup, { bg: string; text: string }>;
  };
  typography: {
    displayLarge: { fontSize: string; fontWeight: number };
    headlineMedium: { fontSize: string; fontWeight: number };
    titleLarge: { fontSize: string; fontWeight: number };
    titleMedium: { fontSize: string; fontWeight: number };
    bodyMedium: { fontSize: string; fontWeight: number };
    labelLarge: { fontSize: string; fontWeight: number };
    labelSmall: { fontSize: string; fontWeight: number };
  };
  spacing: { xs: string; sm: string; md: string; lg: string; xl: string; xxl: string };
  borderRadius: { card: string; inner: string; header: string; chip: string; pill: string; avatar: string };
  shadows: { card: string; primary: string };
}

/** Cor com transparência sobre qualquer valor (inclusive var(--lu-*)). */
export const alpha = (color: string, amount: number) =>
  `color-mix(in srgb, ${color} ${Math.round(amount * 100)}%, transparent)`;

// Grupos musculares: tons discretos sobre as superfícies novas, um por tema.
const muscle = (hue: number, mode: ThemeMode) =>
  mode === "dark"
    ? { bg: `hsl(${hue} 22% 16%)`, text: `hsl(${hue} 70% 78%)` }
    : { bg: `hsl(${hue} 45% 92%)`, text: `hsl(${hue} 60% 28%)` };

const MUSCLE_HUES: Record<MuscleGroup, number> = {
  Peito: 265,
  Tríceps: 230,
  Costas: 110,
  Bíceps: 205,
  Ombros: 30,
  Abdômen: 335,
  Perna: 50,
  Glúteo: 185,
  Trapézio: 130,
  Antebraço: 215,
  Panturrilha: 70,
};

/**
 * Tema do styled-components apontando para as variáveis de design/tokens.css
 * (--lu-*). As cores vêm do CSS: trocar o data-theme do <html> muda tudo sem
 * re-renderizar. Os 5 temas de cor antigos saíram (fase R).
 */
function createAppTheme(mode: ThemeMode): AppTheme {
  return {
    mode,
    colors: {
      primary: "var(--lu-brand)",
      primaryDark: "var(--lu-brand-hover)",
      primaryStrong: "var(--lu-brand-text)",
      primaryText: "var(--lu-brand-text)",
      primaryContainer: alpha("var(--lu-brand)", mode === "dark" ? 0.14 : 0.3),
      primaryGradient: "var(--lu-brand)",
      surface: "var(--lu-surface)",
      surfaceElevated: "var(--lu-surface)",
      background: "var(--lu-bg)",
      onPrimary: "var(--lu-on-brand)",
      onSurface: "var(--lu-text)",
      onSurfaceMuted: "var(--lu-text-2)",
      onBackground: "var(--lu-text)",
      onBackgroundMuted: "var(--lu-text-2)",
      onBackgroundSubtle: "var(--lu-text-3)",
      glassOverlay: "var(--lu-glass-bg)",
      outline: "var(--lu-line-strong)",
      outlineVariant: "var(--lu-line)",
      border: "var(--lu-line-strong)",
      borderAlpha: "1",
      error: "var(--lu-danger)",
      errorContainer: "var(--lu-danger-bg)",
      success: "var(--lu-brand-text)",
      successContainer: alpha("var(--lu-brand)", 0.18),
      warning: "var(--lu-warn)",
      destructive: "var(--lu-danger)",
      muscleGroups: Object.fromEntries(
        Object.entries(MUSCLE_HUES).map(([group, hue]) => [group, muscle(hue, mode)]),
      ) as AppTheme["colors"]["muscleGroups"],
    },
    typography: {
      displayLarge: { fontSize: "22px", fontWeight: 700 },
      headlineMedium: { fontSize: "17px", fontWeight: 700 },
      titleLarge: { fontSize: "17px", fontWeight: 600 },
      titleMedium: { fontSize: "15px", fontWeight: 600 },
      bodyMedium: { fontSize: "13px", fontWeight: 400 },
      labelLarge: { fontSize: "12px", fontWeight: 500 },
      labelSmall: { fontSize: "11px", fontWeight: 400 },
    },
    spacing: { xs: "4px", sm: "8px", md: "16px", lg: "24px", xl: "32px", xxl: "48px" },
    borderRadius: {
      card: "var(--lu-radius-lg)",
      inner: "var(--lu-radius-md)",
      header: "0 0 28px 28px",
      chip: "var(--lu-radius-sm)",
      pill: "var(--lu-radius-pill)",
      avatar: "50%",
    },
    shadows: {
      card: "none",
      primary: "none",
    },
  };
}

export const lightTheme = createAppTheme("light");
export const darkTheme = createAppTheme("dark");
export const buildTheme = createAppTheme;
export const createTheme = createAppTheme;
