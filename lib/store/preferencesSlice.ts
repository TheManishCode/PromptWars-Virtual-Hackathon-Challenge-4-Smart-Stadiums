import type { StateCreator } from "zustand";

export interface PreferencesSlice {
  language: string;
  fanZone: string;
  simpleLanguage: boolean;
  tts: boolean;
  highContrast: boolean;
  setLanguage: (language: string) => void;
  setFanZone: (zoneId: string) => void;
  toggleSimpleLanguage: () => void;
  toggleTts: () => void;
  toggleHighContrast: () => void;
}

export const createPreferencesSlice: StateCreator<PreferencesSlice, [], [], PreferencesSlice> = (set) => ({
  language: "English",
  fanZone: "gate-a",
  simpleLanguage: false,
  tts: false,
  highContrast: false,
  setLanguage: (language) => set({ language }),
  setFanZone: (fanZone) => set({ fanZone }),
  toggleSimpleLanguage: () => set((s) => ({ simpleLanguage: !s.simpleLanguage })),
  toggleTts: () => set((s) => ({ tts: !s.tts })),
  toggleHighContrast: () => set((s) => ({ highContrast: !s.highContrast })),
});
