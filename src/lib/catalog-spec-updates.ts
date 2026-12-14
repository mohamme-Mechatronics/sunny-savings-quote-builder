type SpecRow = { key: string; name: string; category: string; specs: unknown };

const STRINGS: Record<string, number> = {
  INV_DEYE_50K_HV3_1IN: 8,
  INV_DEYE_50K_HV3_2IN: 8,
  INV_DEYE_80K_HV3: 12,
  INV_DEYE_100K_HV3: 20,
  INV_DEYE_125K_HV3: 20,
};

// Parts an assembled unit contains, so a device that already holds the catalog
// gets the missing lines without losing anything the user typed there.
const CONTENTS: Record<string, string[]> = {
  BOX_DC_1G: [
    "المحتويات: صندوق بلاستيك ووتر بروف 8 خطوط",
    "المحتويات: حافظة فيوز DC عدد 2",
    "المحتويات: فيوز DC 32 أمبير عدد 2",
    "المحتويات: قاطع MCB خطين 32 أمبير",
  ],
};

// Follow the 20 kW low-voltage model's sequence; retain model-specific extras after it.
const DEYE_ORDER = [
  /^موديل\s*:/,
  /^قدرة تحمل الإنفرتر دخل من الألواح\s*:/,
  /^الحد الأقصى لجهد الدائرة المفتوحة\s*:/,
  /^عدد المنظمات\s*:/,
  /^الحد الأعلى لتيار الألواح لكل MPPT\s*:/,
  /^مدى الفلتية لكل MPPT\s*:/,
  /^توافق البطاريات\s*:/,
  /^فلتية البطاريات\s*:/,
  /^الحد الأقصى لتيار الشحن(?: والتفريغ)?\s*:/,
  /^عدد مدخل البطاريات\s*:/,
  /^الكفاءة\s*:/,
  /^فلتية الخرج\s*:/,
  /^نطاق درجة حرارة التشغيل\s*:/,
  /^نظام حماية ضد الماء\b|^نظام حماية ضد الماء /,
  /^عدد الـstrings\s*:/,
];
function deyeRank(spec: unknown): number {
  const rank = typeof spec === "string" ? DEYE_ORDER.findIndex((pattern) => pattern.test(spec)) : -1;
  return rank < 0 ? DEYE_ORDER.length : rank;
}

// Translate labels, not electrical ratings: each model retains its own values.
function deyeLine(line: string): string {
  const watts = line.match(/^أقصى قدرة PV Access:\s*([\d.]+) كيلو وات$/);
  if (watts?.[1]) return `قدرة تحمل الإنفرتر دخل من الألواح: ${Number(watts[1]) * 1000} (Wp)`;
  const labels = [
    ["أقصى جهد فولت مستمر PV:", "الحد الأقصى لجهد الدائرة المفتوحة:"],
    ["عدد MPPT:", "عدد المنظمات: MPPT"],
    ["أقصى تيار دخل الألواح:", "الحد الأعلى لتيار الألواح لكل MPPT:"],
    ["مدى جهد فولت MPPT:", "مدى الفلتية لكل MPPT:"],
    ["نوع البطارية:", "توافق البطاريات: نوع"],
    ["مدى جهد البطارية:", "فلتية البطاريات:"],
    ["أقصى تيار شحن/تفريغ:", "الحد الأقصى لتيار الشحن والتفريغ:"],
    ["عدد مدخل البطارية:", "عدد مدخل البطاريات:"],
    ["الكفاءة القصوى:", "الكفاءة:"],
    ["خرج AC:", "فلتية الخرج:"],
    ["درجة حرارة التشغيل:", "نطاق درجة حرارة التشغيل:"],
    ["درجة الحماية ", "نظام حماية ضد الماء "],
  ] as const;
  for (const [from, to] of labels) {
    if (line.startsWith(from)) return to + line.slice(from.length);
  }
  return line;
}

export function updateCatalogSpecs<T extends SpecRow>(row: T): T {
  if (!Array.isArray(row.specs)) return row;
  const original: unknown[] = row.specs;
  const battery = row.category === "batteries";
  const accessory = /^RACK_(EVE|HITHIUM)_HV_(METAL_BASE|CONTROL_BOX_BRACKET)$/.test(row.key);
  const capacity314 = battery && (/(?:^|\D)314\s*(?:أمبير|امبير)/.test(row.name)
    || original.some((s) => typeof s === "string" && /سعة البطارية\s*:\s*314\s*(?:أمبير|امبير)/.test(s)));
  const strings = STRINGS[row.key];
  let specs = original.filter((s) => {
    if (typeof s !== "string") return true;
    if (/^\s*التعبئة\s*:/.test(s)) return false;
    if (row.category === "inverters" && s.includes("قدرة الخرج بالبطارية فقط")) return false;
    if (battery && /^\s*(?:الوزن|وزن)/.test(s)) return false;
    if (accessory && /^\s*(?:الضمان|ضمان)/.test(s)) return false;
    if (row.category === "cables" && /^\s*(?:بلد\s+)?(?:المنشأ|المنشاء|منشأ|منشاء)\s*:/.test(s)) return false;
    if (strings !== undefined && /^\s*عدد (?:السلاسل|الـ?strings|strings)\s*:/i.test(s)) return false;
    return true;
  }).map((s) => {
    if (typeof s !== "string") return s;
    if (capacity314 && /^\s*عدد الدورات\s*:/.test(s)) return "عدد الدورات: 8000 دورة";
    if (battery && /^\s*الوظائف الإضافية\s*:/.test(s) && /Bluetooth|بلوتوث/i.test(s)) {
      return "الوظائف الإضافية: بلوتوث _ واي فاي";
    }
    return row.key.startsWith("INV_DEYE_") ? deyeLine(s) : s;
  });
  if (capacity314 && !specs.some((s) => typeof s === "string" && /^عدد الدورات\s*:/.test(s))) {
    specs.push("عدد الدورات: 8000 دورة");
  }
  if (strings !== undefined) {
    const mppt = specs.findIndex((s) => typeof s === "string" && s.startsWith("عدد المنظمات:"));
    specs.splice(mppt < 0 ? specs.length : mppt + 1, 0, `عدد الـstrings: ${strings}`);
  }
  const contents = CONTENTS[row.key];
  if (contents) {
    const missing = contents.filter((c) => !specs.some((s) => s === c));
    if (missing.length) specs = [...specs, ...missing];
  }
  if (row.key.startsWith("INV_DEYE_")) specs.sort((a, b) => deyeRank(a) - deyeRank(b));
  const name = row.category === "cables"
    ? row.name.replace(/كابل طاقة شمسية LEADER(?! نحاس مجلفن)/g, "كابل طاقة شمسية LEADER نحاس مجلفن")
    : row.name;
  if (name === row.name && specs.length === original.length && specs.every((s, i) => s === original[i])) return row;
  return { ...row, name, specs };
}