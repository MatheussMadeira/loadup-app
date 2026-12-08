import { AppTheme, ThemeMode, ThemePreference } from "@/styles/theme";

export type { AppTheme, ThemeMode, ThemePreference };

declare module "styled-components" {
  export interface DefaultTheme extends AppTheme {}
}
