// One catalog row can belong to more than one section. The row keeps its own
// category (used for price tests and the quote line), and is listed in each
// extra section below as well.
export const EXTRA_SECTIONS: Record<string, string[]> = {
  DC_FIRE_EXTINGUISHER_BREAKER: ["ac_protection"],
};

export const extraSectionsOf = (key: string): string[] => EXTRA_SECTIONS[key] ?? [];

// Battery control keys are grouped by their name, everything else by its own category.
export const primarySectionOf = (key: string, category: string): string =>
  /^(CTRL|KIT)_/.test(key) ? "battery_controls" : category;

// Every section a row should appear in.
export const sectionsOf = (key: string, category: string): string[] =>
  [primarySectionOf(key, category), ...extraSectionsOf(key)];
