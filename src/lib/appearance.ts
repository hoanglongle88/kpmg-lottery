export type StageFont = "classic" | "modern" | "mono" | "beVietnam" | "montserrat" | "playfair" | "lora";
export type MotionMode = "system" | "on" | "off";
export type SpinButtonState = "empty" | "ready" | "rolling" | "again" | "exhausted";
export type SpinButtonAppearance = { label: string; background: string; text: string };

export const fontOptions: { value: StageFont; label: string }[] = [
  { value: "classic", label: "Georgia · cổ điển" },
  { value: "modern", label: "Manrope · hiện đại" },
  { value: "mono", label: "IBM Plex Mono · máy số" },
  { value: "beVietnam", label: "Be Vietnam Pro · rõ dấu Việt" },
  { value: "montserrat", label: "Montserrat · mạnh mẽ" },
  { value: "playfair", label: "Playfair Display · sang trọng" },
  { value: "lora", label: "Lora · mềm mại" },
];

export const buttonStateOptions: { value: SpinButtonState; label: string }[] = [
  { value: "empty", label: "Chưa nạp danh sách" },
  { value: "ready", label: "Sẵn sàng quay" },
  { value: "rolling", label: "Đang quay" },
  { value: "again", label: "Quay lượt tiếp theo" },
  { value: "exhausted", label: "Đã hết vé" },
];

export type Appearance = {
  brandLine: string;
  kicker: string;
  headline: string;
  year: string;
  footerLine: string;
  winnerLine: string;
  headingFont: StageFont;
  bodyFont: StageFont;
  motionMode: MotionMode;
  headingSize: number;
  supportSize: number;
  digitSize: number;
  winnerSize: number;
  buttonSize: number;
  titleColor: string;
  secondaryColor: string;
  accentColor: string;
  buttons: Record<SpinButtonState, SpinButtonAppearance>;
};

export const defaultAppearance: Appearance = {
  brandLine: "Year-End Party 2026",
  kicker: "KPMG DaNang Office · Wonder West",
  headline: "Lucky Draw",
  year: "2026",
  footerLine: "Wonder West · Year-End Party 2026",
  winnerLine: "Congratulation",
  headingFont: "classic",
  bodyFont: "modern",
  motionMode: "on",
  headingSize: 100,
  supportSize: 100,
  digitSize: 100,
  winnerSize: 100,
  buttonSize: 100,
  titleColor: "#fff7ec",
  secondaryColor: "#f9cbdc",
  accentColor: "#ffd08a",
  buttons: {
    empty: { label: "Nạp danh sách vé", background: "#ffce70", text: "#102566" },
    ready: { label: "Bắt đầu quay số", background: "#ffce70", text: "#102566" },
    rolling: { label: "Đang quay số", background: "#ffce70", text: "#102566" },
    again: { label: "Quay lượt tiếp theo", background: "#ffce70", text: "#102566" },
    exhausted: { label: "Đã quay hết vé", background: "#c8d1e8", text: "#102566" },
  },
};

export const stageFonts: Record<StageFont, string> = {
  classic: "Georgia, 'Times New Roman', serif",
  modern: "Manrope, Arial, sans-serif",
  mono: "'IBM Plex Mono', monospace",
  beVietnam: "'Be Vietnam Pro', Manrope, Arial, sans-serif",
  montserrat: "Montserrat, Manrope, Arial, sans-serif",
  playfair: "'Playfair Display', Georgia, serif",
  lora: "Lora, Georgia, serif",
};

const appearanceKey = "kpmg-lottery-appearance-v2";
const previousAppearanceKey = "kpmg-lottery-appearance-v1";
const textLimits: Record<keyof Pick<Appearance, "brandLine" | "kicker" | "headline" | "year" | "footerLine" | "winnerLine">, number> = {
  brandLine: 60,
  kicker: 90,
  headline: 40,
  year: 12,
  footerLine: 90,
  winnerLine: 50,
};

export function loadAppearance(): Appearance {
  try {
    const current = localStorage.getItem(appearanceKey);
    const stored = current ?? localStorage.getItem(previousAppearanceKey);
    if (!stored) return { ...defaultAppearance };
    const data: unknown = JSON.parse(stored);
    if (!data || typeof data !== "object") return { ...defaultAppearance };
    const record = data as Record<string, unknown>;
    const result: Appearance = {
      ...defaultAppearance,
      buttons: { ...defaultAppearance.buttons },
    };
    (Object.keys(textLimits) as (keyof typeof textLimits)[]).forEach((key) => {
      if (typeof record[key] === "string") result[key] = record[key].slice(0, textLimits[key]);
    });
    for (const key of ["headingFont", "bodyFont"] as const) {
      const font = record[key];
      if (fontOptions.some((option) => option.value === font)) result[key] = font as StageFont;
    }
    if (record.motionMode === "on" || record.motionMode === "off" || (current && record.motionMode === "system")) {
      result.motionMode = record.motionMode;
    }
    for (const [key, min, max] of [
      ["headingSize", 70, 150],
      ["supportSize", 70, 150],
      ["digitSize", 70, 110],
      ["winnerSize", 70, 150],
      ["buttonSize", 80, 140],
    ] as const) {
      const size = record[key];
      if (typeof size === "number" && Number.isFinite(size)) result[key] = Math.min(max, Math.max(min, Math.round(size)));
    }
    for (const key of ["titleColor", "secondaryColor", "accentColor"] as const) {
      const color = record[key];
      if (typeof color === "string" && /^#[0-9a-fA-F]{6}$/.test(color)) result[key] = color;
    }
    const buttons = record.buttons;
    if (buttons && typeof buttons === "object") {
      const buttonRecords = buttons as Record<string, unknown>;
      for (const { value: state } of buttonStateOptions) {
        const candidate = buttonRecords[state];
        if (!candidate || typeof candidate !== "object") continue;
        const item = candidate as Record<string, unknown>;
        const fallback = defaultAppearance.buttons[state];
        result.buttons[state] = {
          label: typeof item.label === "string" ? item.label.slice(0, 40) : fallback.label,
          background: typeof item.background === "string" && /^#[0-9a-fA-F]{6}$/.test(item.background) ? item.background : fallback.background,
          text: typeof item.text === "string" && /^#[0-9a-fA-F]{6}$/.test(item.text) ? item.text : fallback.text,
        };
      }
    }
    return result;
  } catch {
    return { ...defaultAppearance };
  }
}

export function saveAppearance(appearance: Appearance) {
  localStorage.setItem(appearanceKey, JSON.stringify(appearance));
}

export type StoredBackground = { blob: Blob; name: string };
const databaseName = "kpmg-lottery-stage-assets";
const storeName = "images";
const backgroundKey = "stage-background";

function openAssetDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!window.indexedDB) {
      reject(new Error("Trình duyệt không hỗ trợ lưu ảnh nền."));
      return;
    }
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(storeName)) request.result.createObjectStore(storeName);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function loadBackground(): Promise<StoredBackground | null> {
  const database = await openAssetDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const request = database.transaction(storeName, "readonly").objectStore(storeName).get(backgroundKey);
      request.onsuccess = () => {
        const value = request.result as StoredBackground | undefined;
        resolve(value?.blob instanceof Blob ? value : null);
      };
      request.onerror = () => reject(request.error);
    });
  } finally {
    database.close();
  }
}

export async function saveBackground(background: StoredBackground | null): Promise<void> {
  const database = await openAssetDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(storeName, "readwrite");
      if (background) transaction.objectStore(storeName).put(background, backgroundKey);
      else transaction.objectStore(storeName).delete(backgroundKey);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    database.close();
  }
}
