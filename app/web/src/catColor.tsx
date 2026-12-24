import { createContext, useContext } from "react";
import type { CatColor } from "./api";

/** Fur colours of the site's cat. Light fur gets a thin outline so the cat stays visible on the light page. */
export const PALETTE: Record<CatColor, { fur: string; scared: string; outline?: string; swatch: string }> = {
  black: { fur: "#111", scared: "#2a2a2a", swatch: "#111" },
  grey: { fur: "#7d8189", scared: "#8d9199", swatch: "#7d8189" },
  white: { fur: "#f7f4ee", scared: "#fbf9f4", outline: "#3a2b2c", swatch: "#f7f4ee" },
  ginger: { fur: "#d9822b", scared: "#e0913f", swatch: "#d9822b" },
  cream: { fur: "#ecd3a7", scared: "#f1dcb6", outline: "#6b5233", swatch: "#ecd3a7" },
};

/** The colour chosen in the survey; every <Cat> on the page reads it. */
export const CatColorContext = createContext<CatColor>("black");
export const useCatColor = () => useContext(CatColorContext);
