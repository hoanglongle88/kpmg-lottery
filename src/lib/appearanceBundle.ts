import {
  type Appearance,
  type StoredBackground,
  buttonStateOptions,
  fontOptions,
} from "./appearance";

const FORMAT = "kpmg-lottery-appearance";
const VERSION = 1;
const MAX_ARCHIVE_BYTES = 20 * 1024 * 1024;
const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
const MAX_MANIFEST_BYTES = 64 * 1024;
const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/avif"]);

type Manifest = {
  format: typeof FORMAT;
  version: typeof VERSION;
  exportedAt: string;
  appearance: Appearance;
  background: { name: string; type: string } | null;
};

export type ImportedAppearance = {
  appearance: Appearance;
  background: StoredBackground | null;
  exportedAt: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function isColor(value: unknown): value is string {
  return typeof value === "string" && /^#[0-9a-fA-F]{6}$/.test(value);
}

function validateAppearance(value: unknown): Appearance {
  if (!isRecord(value)) throw new Error("Cấu hình giao diện không hợp lệ.");
  const textLimits = {
    brandLine: 60,
    kicker: 90,
    headline: 40,
    year: 12,
    footerLine: 90,
    winnerLine: 50,
  } as const;
  const appearance: Record<string, unknown> = {};
  for (const [key, maxLength] of Object.entries(textLimits)) {
    const text = value[key];
    if (typeof text !== "string" || text.length > maxLength) {
      throw new Error(`Nội dung “${key}” trong gói giao diện không hợp lệ.`);
    }
    appearance[key] = text;
  }
  for (const key of ["headingFont", "bodyFont"] as const) {
    if (!fontOptions.some((option) => option.value === value[key])) {
      throw new Error("Gói giao diện dùng font không được hỗ trợ.");
    }
    appearance[key] = value[key];
  }
  if (value.motionMode !== "system" && value.motionMode !== "on" && value.motionMode !== "off") {
    throw new Error("Chế độ hiệu ứng trong gói giao diện không hợp lệ.");
  }
  appearance.motionMode = value.motionMode;
  for (const [key, min, max] of [
    ["headingSize", 70, 150],
    ["supportSize", 70, 150],
    ["digitSize", 70, 110],
    ["winnerSize", 70, 150],
    ["buttonSize", 80, 140],
  ] as const) {
    const size = value[key];
    if (typeof size !== "number" || !Number.isInteger(size) || size < min || size > max) {
      throw new Error("Cỡ chữ trong gói giao diện không hợp lệ.");
    }
    appearance[key] = size;
  }
  for (const key of ["titleColor", "secondaryColor", "accentColor"] as const) {
    if (!isColor(value[key])) throw new Error("Màu sắc trong gói giao diện không hợp lệ.");
    appearance[key] = value[key];
  }
  if (!isRecord(value.buttons)) throw new Error("Cấu hình nút quay không hợp lệ.");
  const buttons: Record<string, unknown> = {};
  for (const { value: state } of buttonStateOptions) {
    const button = value.buttons[state];
    if (!isRecord(button) || typeof button.label !== "string" || button.label.length > 40 ||
      !isColor(button.background) || !isColor(button.text)) {
      throw new Error(`Cấu hình nút “${state}” không hợp lệ.`);
    }
    buttons[state] = {
      label: button.label,
      background: button.background,
      text: button.text,
    };
  }
  appearance.buttons = buttons;
  return appearance as Appearance;
}

export async function createAppearanceBundle(
  appearance: Appearance,
  background: StoredBackground | null,
): Promise<Blob> {
  const { strToU8, zipSync } = await import("fflate");
  const manifest: Manifest = {
    format: FORMAT,
    version: VERSION,
    exportedAt: new Date().toISOString(),
    appearance,
    background: background ? { name: background.name, type: background.blob.type } : null,
  };
  const entries: Record<string, Uint8Array | [Uint8Array, { level: 0 }]> = {
    "appearance.json": strToU8(JSON.stringify(manifest, null, 2)),
  };
  if (background) {
    entries["background.bin"] = [new Uint8Array(await background.blob.arrayBuffer()), { level: 0 }];
  }
  const zip = zipSync(entries, { level: 0 });
  return new Blob([zip], { type: "application/zip" });
}

export async function readAppearanceBundle(file: File): Promise<ImportedAppearance> {
  if (file.size > MAX_ARCHIVE_BYTES) throw new Error("Gói giao diện cần nhỏ hơn 20 MB.");
  const { strFromU8, unzipSync } = await import("fflate");
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(new Uint8Array(await file.arrayBuffer()), {
      filter: ({ name, originalSize }) =>
        (name === "appearance.json" && originalSize <= MAX_MANIFEST_BYTES) ||
        (name === "background.bin" && originalSize <= MAX_IMAGE_BYTES),
    });
  } catch {
    throw new Error("Không đọc được file ZIP giao diện.");
  }
  if (!files["appearance.json"]) throw new Error("File ZIP thiếu cấu hình giao diện hợp lệ.");

  let value: unknown;
  try {
    value = JSON.parse(strFromU8(files["appearance.json"]));
  } catch {
    throw new Error("File cấu hình giao diện không phải JSON hợp lệ.");
  }
  if (!isRecord(value) || value.format !== FORMAT || value.version !== VERSION) {
    throw new Error("File này không phải gói giao diện KPMG Lottery được hỗ trợ.");
  }
  const appearance = validateAppearance(value.appearance);
  if (typeof value.exportedAt !== "string") throw new Error("Ngày xuất giao diện không hợp lệ.");

  let background: StoredBackground | null = null;
  if (value.background !== null) {
    const info = value.background;
    if (!isRecord(info) || typeof info.name !== "string" || info.name.length > 180 ||
      typeof info.type !== "string" || !IMAGE_TYPES.has(info.type) || !files["background.bin"]) {
      throw new Error("Ảnh nền trong gói giao diện không hợp lệ.");
    }
    const image = new Blob([Uint8Array.from(files["background.bin"])], { type: info.type });
    const url = URL.createObjectURL(image);
    try {
      const preview = new Image();
      preview.src = url;
      await preview.decode();
    } catch {
      throw new Error("Không thể mở ảnh nền trong gói giao diện.");
    } finally {
      URL.revokeObjectURL(url);
    }
    background = { blob: image, name: info.name };
  }
  return { appearance, background, exportedAt: value.exportedAt };
}
