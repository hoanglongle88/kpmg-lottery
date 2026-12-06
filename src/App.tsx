import { type CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Check,
  ChevronDown,
  Download,
  FileSpreadsheet,
  History,
  Maximize2,
  Minimize2,
  Music2,
  Pause,
  Palette,
  Play,
  RotateCcw,
  Settings2,
  Sparkles,
  Upload,
  Volume2,
  X,
} from "lucide-react";
import { Button } from "./components/ui/button";
import { Fireworks } from "./components/Fireworks";
import { JackpotStars } from "./components/JackpotStars";
import { FittedWinnerTitle } from "./components/FittedWinnerTitle";
import { secureRandomIndex, sha256Hex } from "./lib/draw";
import {
  type Appearance,
  type SpinButtonAppearance,
  type SpinButtonState,
  buttonStateOptions,
  defaultAppearance,
  fontOptions,
  loadAppearance,
  loadBackground,
  saveAppearance,
  saveBackground,
  stageFonts,
} from "./lib/appearance";
import { type ImportedAppearance, createAppearanceBundle, readAppearanceBundle } from "./lib/appearanceBundle";

type Entrant = { id: string; ticket: string; sourceRow: number };
type Winner = Entrant & { wonAt: string };
type ReelRun = { id: number; digits: number[]; target: number; duration: number };
type PanelPage = "draw" | "history" | "appearance" | "system";
const appearanceTextFields = [
  { key: "brandLine", label: "Dòng cạnh logo", maxLength: 60 },
  { key: "kicker", label: "Dòng trên tiêu đề", maxLength: 90 },
  { key: "headline", label: "Tiêu đề chính", maxLength: 40 },
  { key: "year", label: "Năm / nhãn cạnh tiêu đề", maxLength: 12 },
  { key: "footerLine", label: "Dòng dưới sân khấu", maxLength: 90 },
  { key: "winnerLine", label: "Lời chúc khi trúng", maxLength: 50 },
] as const;
const appearanceSizeFields = [
  { key: "headingSize", label: "Tiêu đề", min: 70, max: 150 },
  { key: "supportSize", label: "Chữ phụ và chân trang", min: 70, max: 150 },
  { key: "digitSize", label: "Bốn số quay", min: 70, max: 110 },
  { key: "winnerSize", label: "Lời chúc trúng thưởng", min: 70, max: 150 },
  { key: "buttonSize", label: "Chữ trên nút quay", min: 80, max: 140 },
] as const;
type AuditEvent =
  | {
      type: "draw";
      at: string;
      drawNumber: number;
      eligibleBefore: number;
      ticket: string;
      id: string;
    }
  | { type: "reset"; at: string; previousWinnerCount: number }
  | { type: "clear"; at: string; previousWinnerCount: number };
type AuditSession = {
  fileName: string;
  fileSha256: string;
  importedAt: string;
  entrants: Entrant[];
  events: AuditEvent[];
};
const auditStorageKey = "kpmg-lottery-audit-v1";
const activeStorageKey = "kpmg-lottery-active-v1";
type ActiveSession = {
  entrants: Entrant[];
  winners: Winner[];
  fileName: string;
};

function cleanEntrant(value: unknown): Entrant | null {
  if (!value || typeof value !== "object") return null;
  const entry = value as Record<string, unknown>;
  const id = String(entry.id ?? "").trim();
  const ticket = String(entry.ticket ?? "").trim();
  if (!id || !/^\d{4}$/.test(ticket)) return null;
  return { id, ticket, sourceRow: Number(entry.sourceRow) || 0 };
}

function loadActiveSession(): ActiveSession | null {
  try {
    const stored = localStorage.getItem(activeStorageKey);
    if (!stored) return null;
    const value: unknown = JSON.parse(stored);
    if (
      value &&
      typeof value === "object" &&
      "entrants" in value &&
      "winners" in value &&
      "fileName" in value &&
      Array.isArray(value.entrants) &&
      Array.isArray(value.winners) &&
      typeof value.fileName === "string"
    ) {
      const entrants = value.entrants.map(cleanEntrant).filter((entry): entry is Entrant => entry !== null);
      const winners = value.winners.flatMap((entry) => {
        const cleaned = cleanEntrant(entry);
        return cleaned ? [{ ...cleaned, wonAt: String(entry?.wonAt ?? "") }] : [];
      });
      return { entrants, winners, fileName: value.fileName };
    }
    return null;
  } catch {
    return null;
  }
}

const restoredSession = loadActiveSession();

function loadAuditSessions(): AuditSession[] {
  try {
    const stored = localStorage.getItem(auditStorageKey);
    const value: unknown = stored ? JSON.parse(stored) : [];
    if (!Array.isArray(value)) return [];
    return value.map((session: AuditSession) => ({
      fileName: String(session.fileName ?? ""),
      fileSha256: String(session.fileSha256 ?? ""),
      importedAt: String(session.importedAt ?? ""),
      entrants: Array.isArray(session.entrants)
        ? session.entrants.map(cleanEntrant).filter((entry): entry is Entrant => entry !== null)
        : [],
      events: Array.isArray(session.events)
        ? session.events.map((event) => event.type === "draw"
          ? { type: "draw" as const, at: event.at, drawNumber: event.drawNumber, eligibleBefore: event.eligibleBefore, ticket: event.ticket, id: event.id }
          : event)
        : [],
    }));
  } catch {
    return [];
  }
}

function normalizeHeader(value: unknown) {
  return String(value ?? "")
    .trim()
    .toLocaleLowerCase("vi")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9]/g, "");
}

function normalizeTicket(value: unknown) {
  if (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= 9999
  )
    return String(value).padStart(4, "0");
  const raw = String(value ?? "").trim();
  if (/^\d{1,4}$/.test(raw)) return raw.padStart(4, "0");
  return raw;
}

function parseRows(rows: unknown[][]): {
  entrants: Entrant[];
  errors: string[];
} {
  const errors: string[] = [];
  if (!rows.length)
    return { entrants: [], errors: ["File Excel chưa có dữ liệu."] };
  const headers = rows[0].map(normalizeHeader);
  const indexOf = (keys: string[]) =>
    headers.findIndex((header) => keys.includes(header));
  const ticketIndex = indexOf([
    "sove",
    "masove",
    "ticket",
    "ticketnumber",
    "sothe",
  ]);
  const orderIndex = indexOf(["stt", "no", "number", "order"]);
  if (orderIndex < 0 || ticketIndex < 0)
    return {
      entrants: [],
      errors: [
        "Không tìm thấy cột STT hoặc Số vé. Dùng các tiêu đề: STT, Số vé.",
      ],
    };

  const entrants: Entrant[] = [];
  const ticketRows = new Map<string, number>();
  const orderRows = new Map<string, number>();
  rows.slice(1).forEach((row, offset) => {
    const sourceRow = offset + 2;
    const id = String(row[orderIndex] ?? "").trim();
    const ticket = normalizeTicket(row[ticketIndex]);
    if (!id && !ticket) return;
    if (!id) {
      errors.push(`Dòng ${sourceRow}: thiếu STT.`);
      return;
    }
    if (!/^\d{4}$/.test(ticket)) {
      errors.push(
        `Dòng ${sourceRow}: số vé “${ticket || "trống"}” phải gồm 4 chữ số.`,
      );
      return;
    }
    if (ticketRows.has(ticket)) {
      errors.push(
        `Dòng ${sourceRow}: số vé ${ticket} bị trùng với dòng ${ticketRows.get(ticket)}.`,
      );
      return;
    }
    if (orderRows.has(id)) {
      errors.push(`Dòng ${sourceRow}: STT ${id} bị trùng với dòng ${orderRows.get(id)}.`);
      return;
    }
    ticketRows.set(ticket, sourceRow);
    orderRows.set(id, sourceRow);
    entrants.push({ id, ticket, sourceRow });
  });
  if (!entrants.length && !errors.length)
    errors.push("Không tìm thấy số vé hợp lệ trong file.");
  return { entrants, errors };
}

async function downloadTemplate() {
  const XLSX = await import("xlsx");
  const sheet = XLSX.utils.aoa_to_sheet([["STT", "Số vé"]]);
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, "Danh sách");
  XLSX.writeFile(book, "mau-danh-sach-ve.xlsx");
}

function App() {
  const systemReduceMotion = useReducedMotion();
  const inputRef = useRef<HTMLInputElement>(null);
  const musicInputRef = useRef<HTMLInputElement>(null);
  const backgroundInputRef = useRef<HTMLInputElement>(null);
  const appearanceInputRef = useRef<HTMLInputElement>(null);
  const panelScrollRef = useRef<HTMLDivElement>(null);
  const backgroundVersionRef = useRef(0);
  const audioRef = useRef<HTMLAudioElement>(null);
  const reelRunIdRef = useRef(0);
  const completedReelsRef = useRef(new Set<number>());
  const drawCompletionRef = useRef<(() => void) | null>(null);
  const [entrants, setEntrants] = useState<Entrant[]>(
    restoredSession?.entrants ?? [],
  );
  const [winners, setWinners] = useState<Winner[]>(
    restoredSession?.winners ?? [],
  );
  const [rolling, setRolling] = useState(false);
  const [reelRuns, setReelRuns] = useState<(ReelRun | null)[]>([null, null, null, null]);
  const [stopped, setStopped] = useState<number[]>(
    restoredSession?.winners[0]?.ticket.split("").map(Number) ?? [0, 0, 0, 0],
  );
  const [settled, setSettled] = useState<boolean[]>(
    restoredSession?.winners.length
      ? [true, true, true, true]
      : [false, false, false, false],
  );
  const [winner, setWinner] = useState<Winner | null>(
    restoredSession?.winners[0] ?? null,
  );
  const [celebrateTicket, setCelebrateTicket] = useState<string | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [notice, setNotice] = useState("");
  const [fileName, setFileName] = useState(restoredSession?.fileName ?? "");
  const [dragging, setDragging] = useState(false);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [activePanel, setActivePanel] = useState<PanelPage>("draw");
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [systemError, setSystemError] = useState("");
  const [musicUrl, setMusicUrl] = useState<string | null>(null);
  const [musicName, setMusicName] = useState("");
  const [musicPlaying, setMusicPlaying] = useState(false);
  const [musicVolume, setMusicVolume] = useState(0.6);
  const [musicError, setMusicError] = useState("");
  const [appearance, setAppearance] = useState<Appearance>(loadAppearance);
  const [editingButtonState, setEditingButtonState] = useState<SpinButtonState>("ready");
  const [backgroundUrl, setBackgroundUrl] = useState<string | null>(null);
  const [backgroundName, setBackgroundName] = useState("");
  const [backgroundBusy, setBackgroundBusy] = useState(false);
  const [appearanceStorageError, setAppearanceStorageError] = useState("");
  const [backgroundError, setBackgroundError] = useState("");
  const [bundleBusy, setBundleBusy] = useState(false);
  const [bundleError, setBundleError] = useState("");
  const [bundleNotice, setBundleNotice] = useState("");
  const [bundlePreview, setBundlePreview] = useState<(ImportedAppearance & { fileName: string; imageUrl: string | null }) | null>(null);
  const [drawError, setDrawError] = useState("");
  const [auditSessions, setAuditSessions] =
    useState<AuditSession[]>(loadAuditSessions);
  const [auditStorageError, setAuditStorageError] = useState("");
  const available = useMemo(
    () =>
      entrants.filter(
        (entrant) => !winners.some((item) => item.ticket === entrant.ticket),
      ),
    [entrants, winners],
  );
  const currentAudit = auditSessions[auditSessions.length - 1];
  const reduceMotion = appearance.motionMode === "off" ||
    (appearance.motionMode === "system" && Boolean(systemReduceMotion));
  const jackpotActive = Boolean(winner && celebrateTicket === winner.ticket && !reduceMotion);
  const spinButtonState: SpinButtonState = rolling
    ? "rolling"
    : !entrants.length
      ? "empty"
      : !available.length
        ? "exhausted"
        : winner
          ? "again"
          : "ready";
  const spinButtonAppearance = appearance.buttons[spinButtonState];
  const stageStyle = {
    "--stage-heading-font": stageFonts[appearance.headingFont],
    "--stage-body-font": stageFonts[appearance.bodyFont],
    "--stage-title-color": appearance.titleColor,
    "--stage-secondary-color": appearance.secondaryColor,
    "--stage-accent-color": appearance.accentColor,
    "--stage-heading-scale": appearance.headingSize / 100,
    "--stage-support-scale": appearance.supportSize / 100,
    "--stage-digit-scale": appearance.digitSize / 100,
    "--stage-winner-scale": appearance.winnerSize / 100,
    "--stage-button-scale": appearance.buttonSize / 100,
    "--stage-spin-bg": spinButtonAppearance.background,
    "--stage-spin-text": spinButtonAppearance.text,
  } as CSSProperties;

  useEffect(() => {
    if (panelScrollRef.current) panelScrollRef.current.scrollTop = 0;
  }, [activePanel]);

  useEffect(() => {
    try {
      saveAppearance(appearance);
      setAppearanceStorageError("");
    } catch {
      setAppearanceStorageError("Không lưu được nội dung và màu sắc trên trình duyệt này.");
    }
  }, [appearance]);

  useEffect(() => {
    let cancelled = false;
    const version = backgroundVersionRef.current;
    void loadBackground().then((background) => {
      if (cancelled || version !== backgroundVersionRef.current || !background) return;
      setBackgroundUrl(URL.createObjectURL(background.blob));
      setBackgroundName(background.name);
    }).catch(() => {
      if (!cancelled) setBackgroundError("Không đọc được ảnh nền đã lưu trên trình duyệt.");
    });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => () => {
    if (backgroundUrl) URL.revokeObjectURL(backgroundUrl);
  }, [backgroundUrl]);

  useEffect(() => () => {
    if (bundlePreview?.imageUrl) URL.revokeObjectURL(bundlePreview.imageUrl);
  }, [bundlePreview]);

  useEffect(() => {
    try {
      if (auditSessions.length)
        localStorage.setItem(auditStorageKey, JSON.stringify(auditSessions));
      else localStorage.removeItem(auditStorageKey);
      setAuditStorageError("");
    } catch {
      setAuditStorageError(
        "Không lưu được nhật ký trên trình duyệt. Hãy tải nhật ký trước khi đóng trang.",
      );
    }
  }, [auditSessions]);

  useEffect(() => {
    try {
      if (entrants.length)
        localStorage.setItem(
          activeStorageKey,
          JSON.stringify({
            entrants,
            winners,
            fileName,
          } satisfies ActiveSession),
        );
      else localStorage.removeItem(activeStorageKey);
    } catch {
      setAuditStorageError(
        "Không lưu được phiên quay trên trình duyệt. Hãy tải nhật ký trước khi đóng trang.",
      );
    }
  }, [entrants, winners, fileName]);

  const appendAuditEvent = (event: AuditEvent) => {
    setAuditSessions((sessions) =>
      sessions.map((session, index) =>
        index === sessions.length - 1
          ? { ...session, events: [...session.events, event] }
          : session,
      ),
    );
  };

  const downloadAudit = () => {
    const contents = JSON.stringify(
      {
        format: "kpmg-lottery-audit-v1",
        exportedAt: new Date().toISOString(),
        selectionMethod:
          "crypto.getRandomValues Uint32 with rejection sampling",
        sessions: auditSessions,
      },
      null,
      2,
    );
    const url = URL.createObjectURL(
      new Blob([contents], { type: "application/json" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = "nhat-ky-quay-so-kpmg.json";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  useEffect(
    () => () => {
      if (musicUrl) URL.revokeObjectURL(musicUrl);
    },
    [musicUrl],
  );

  useEffect(() => {
    if (audioRef.current) audioRef.current.volume = musicVolume;
  }, [musicVolume]);

  useEffect(() => {
    const updateFullscreen = () =>
      setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", updateFullscreen);
    return () =>
      document.removeEventListener("fullscreenchange", updateFullscreen);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
      setSystemError("");
    } catch {
      setSystemError("Trình duyệt chưa cho phép bật toàn màn hình.");
    }
  };

  const importMusic = (file?: File) => {
    if (!file) return;
    if (
      !file.type.startsWith("audio/") &&
      !/\.(mp3|wav|ogg|m4a|aac)$/i.test(file.name)
    ) {
      setMusicError("Chọn file âm thanh MP3, WAV, OGG, M4A hoặc AAC.");
      return;
    }
    audioRef.current?.pause();
    setMusicPlaying(false);
    setMusicError("");
    setMusicName(file.name);
    setMusicUrl(URL.createObjectURL(file));
    if (musicInputRef.current) musicInputRef.current.value = "";
  };

  const toggleMusic = async () => {
    const audio = audioRef.current;
    if (!audio || !musicUrl) return;
    if (!audio.paused) {
      audio.pause();
      return;
    }
    try {
      await audio.play();
      setMusicError("");
    } catch {
      setMusicError(
        "Không phát được file này. Hãy thử file MP3 hoặc WAV khác.",
      );
    }
  };

  const removeMusic = () => {
    audioRef.current?.pause();
    setMusicUrl(null);
    setMusicName("");
    setMusicPlaying(false);
    setMusicError("");
  };

  function updateAppearance<K extends keyof Appearance>(key: K, value: Appearance[K]) {
    setAppearance((current) => ({ ...current, [key]: value }));
  }

  function updateButtonAppearance<K extends keyof SpinButtonAppearance>(state: SpinButtonState, key: K, value: SpinButtonAppearance[K]) {
    setAppearance((current) => ({
      ...current,
      buttons: {
        ...current.buttons,
        [state]: { ...current.buttons[state], [key]: value },
      },
    }));
  }

  const importBackground = async (file?: File) => {
    if (!file) return;
    setBackgroundError("");
    if (!/^image\/(jpeg|png|webp|avif)$/.test(file.type)) {
      setBackgroundError("Chọn ảnh JPG, PNG, WebP hoặc AVIF.");
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setBackgroundError("Ảnh nền cần nhỏ hơn 15 MB.");
      return;
    }
    backgroundVersionRef.current += 1;
    setBackgroundBusy(true);
    const url = URL.createObjectURL(file);
    try {
      const preview = new Image();
      preview.src = url;
      await preview.decode();
      await saveBackground({ blob: file, name: file.name });
      setBackgroundUrl(url);
      setBackgroundName(file.name);
    } catch {
      URL.revokeObjectURL(url);
      setBackgroundError("Không thể đọc hoặc lưu ảnh này. Hãy chọn ảnh khác.");
    } finally {
      setBackgroundBusy(false);
      if (backgroundInputRef.current) backgroundInputRef.current.value = "";
    }
  };

  const resetAppearanceBackground = async () => {
    if (backgroundBusy) return;
    backgroundVersionRef.current += 1;
    setBackgroundBusy(true);
    try {
      await saveBackground(null);
      setBackgroundUrl(null);
      setBackgroundName("");
      setBackgroundError("");
    } catch {
      setBackgroundError("Không thể xóa ảnh nền đã lưu trên trình duyệt.");
    } finally {
      setBackgroundBusy(false);
    }
  };

  const resetAppearance = async () => {
    setAppearance({ ...defaultAppearance });
    await resetAppearanceBackground();
  };

  const exportAppearance = async () => {
    if (bundleBusy || backgroundBusy) return;
    setBundleBusy(true);
    setBundleError("");
    setBundleNotice("");
    try {
      const background = await loadBackground();
      const bundle = await createAppearanceBundle(appearance, background);
      const url = URL.createObjectURL(bundle);
      const link = document.createElement("a");
      link.href = url;
      link.download = `kpmg-giao-dien-${new Date().toISOString().slice(0, 10)}.zip`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      setBundleNotice("Đã xuất giao diện. File ZIP không chứa nhạc nền hoặc danh sách vé.");
    } catch {
      setBundleError("Không thể xuất giao diện. Hãy thử lại.");
    } finally {
      setBundleBusy(false);
    }
  };

  const importAppearanceBundle = async (file?: File) => {
    if (!file || bundleBusy) return;
    setBundleBusy(true);
    setBundleError("");
    setBundleNotice("");
    setBundlePreview(null);
    try {
      const imported = await readAppearanceBundle(file);
      setBundlePreview({
        ...imported,
        fileName: file.name,
        imageUrl: imported.background ? URL.createObjectURL(imported.background.blob) : null,
      });
    } catch (error) {
      setBundleError(error instanceof Error ? error.message : "Không thể đọc gói giao diện.");
    } finally {
      setBundleBusy(false);
      if (appearanceInputRef.current) appearanceInputRef.current.value = "";
    }
  };

  const applyAppearanceBundle = async () => {
    if (!bundlePreview || bundleBusy || backgroundBusy || rolling) return;
    setBundleBusy(true);
    setBundleError("");
    try {
      await saveBackground(bundlePreview.background);
      backgroundVersionRef.current += 1;
      setBackgroundUrl(bundlePreview.background ? URL.createObjectURL(bundlePreview.background.blob) : null);
      setBackgroundName(bundlePreview.background?.name ?? "");
      setAppearance(bundlePreview.appearance);
      setBundlePreview(null);
      setBundleNotice("Đã áp dụng giao diện trên thiết bị này.");
    } catch {
      setBundleError("Không thể lưu giao diện trên thiết bị này. Hãy kiểm tra dung lượng trình duyệt.");
    } finally {
      setBundleBusy(false);
    }
  };

  const readFile = useCallback(async (file?: File) => {
    if (!file) return;
    setErrors([]);
    setNotice("");
    setDrawError("");
    try {
      const XLSX = await import("xlsx");
      const bytes = await file.arrayBuffer();
      const workbook = XLSX.read(bytes, { type: "array", cellDates: false });
      const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
      if (!firstSheet) throw new Error("File không có trang tính.");
      const rows = XLSX.utils.sheet_to_json<unknown[]>(firstSheet, {
        header: 1,
        raw: false,
        defval: "",
      });
      const parsed = parseRows(rows);
      setErrors(parsed.errors);
      if (parsed.entrants.length && !parsed.errors.length) {
        const fileSha256 = await sha256Hex(bytes);
        setEntrants(parsed.entrants);
        setWinners([]);
        setStopped([0, 0, 0, 0]);
        setFileName(file.name);
        setWinner(null);
        setCelebrateTicket(null);
        setAuditSessions((sessions) => [
          ...sessions,
          {
            fileName: file.name,
            fileSha256,
            importedAt: new Date().toISOString(),
            entrants: parsed.entrants,
            events: [],
          },
        ]);
        setNotice(
          `Đã nạp ${parsed.entrants.length} vé hợp lệ từ ${file.name}.`,
        );
        setControlsOpen(false);
      }
    } catch (error) {
      setErrors([
        error instanceof Error
          ? error.message
          : "Không thể đọc file Excel này.",
      ]);
    } finally {
      if (inputRef.current) inputRef.current.value = "";
    }
  }, []);

  const spin = async () => {
    if (rolling || !available.length) return;
    if (!currentAudit) {
      setDrawError(
        "Thiếu nhật ký phiên quay. Hãy nạp lại file vé trước khi quay.",
      );
      return;
    }
    let selected: Entrant;
    try {
      selected = available[secureRandomIndex(available.length)];
    } catch {
      setDrawError("Không thể lấy số ngẫu nhiên an toàn từ trình duyệt này.");
      return;
    }
    const eligibleBefore = available.length;
    completedReelsRef.current.clear();
    reelRunIdRef.current += 1;
    setRolling(true);
    setWinner(null);
    setCelebrateTicket(null);
    setErrors([]);
    setDrawError("");
    const target = selected.ticket.split("").map(Number);
    const completeWinner = () => {
      const completed: Winner = {
        ...selected,
        wonAt: new Intl.DateTimeFormat("vi-VN", {
          hour: "2-digit",
          minute: "2-digit",
        }).format(new Date()),
      };
      appendAuditEvent({
        type: "draw",
        at: new Date().toISOString(),
        drawNumber: winners.length + 1,
        eligibleBefore,
        ticket: selected.ticket,
        id: selected.id,
      });
      setWinner(completed);
      setCelebrateTicket(selected.ticket);
      setWinners((items) => [completed, ...items]);
      setRolling(false);
    };
    if (reduceMotion) {
      setReelRuns([null, null, null, null]);
      setStopped(target);
      setSettled([true, true, true, true]);
      await new Promise((resolve) => window.setTimeout(resolve, 250));
      completeWinner();
      return;
    }
    drawCompletionRef.current = completeWinner;
    setSettled([false, false, false, false]);
    setReelRuns(target.map((digit, index) => {
      const start = stopped[index];
      const fullCycles = 4 + index;
      const finalOffset = (digit - start + 10) % 10;
      const steps = fullCycles * 10 + finalOffset;
      return {
        id: reelRunIdRef.current,
        digits: Array.from({ length: steps + 1 }, (_, step) => (start + step) % 10),
        target: digit,
        duration: 3.6 + index * 1.7,
      };
    }));
  };

  const finishReel = (index: number) => {
    const run = reelRuns[index];
    if (!run || completedReelsRef.current.has(index)) return;
    completedReelsRef.current.add(index);
    setStopped((current) => current.map((digit, slot) => slot === index ? run.target : digit));
    setSettled((current) => current.map((value, slot) => slot === index ? true : value));
    if (completedReelsRef.current.size === 4) {
      drawCompletionRef.current?.();
      drawCompletionRef.current = null;
    }
  };

  const resetDraw = () => {
    if (rolling) return;
    appendAuditEvent({
      type: "reset",
      at: new Date().toISOString(),
      previousWinnerCount: winners.length,
    });
    setWinners([]);
    setWinner(null);
    setCelebrateTicket(null);
    setStopped([0, 0, 0, 0]);
    setNotice("Đã đặt lại lượt quay. Danh sách vé vẫn được giữ.");
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragging(false);
    void readFile(event.dataTransfer.files[0]);
  };

  return (
    <main className="stage-app" id="main" style={stageStyle} data-motion-mode={appearance.motionMode}>
      <audio
        ref={audioRef}
        className="audio-source"
        src={musicUrl ?? undefined}
        loop
        preload="metadata"
        onPlay={() => setMusicPlaying(true)}
        onPause={() => setMusicPlaying(false)}
        onError={() =>
          setMusicError(
            "Không đọc được file nhạc này. Hãy thử file MP3 hoặc WAV khác.",
          )
        }
      />
      <div
        className="stage-background"
        style={backgroundUrl ? { backgroundImage: `url(${backgroundUrl})` } : undefined}
        aria-hidden="true"
      />
      {winner && celebrateTicket === winner.ticket && !reduceMotion && (
        <>
          <Fireworks key={`fireworks-${winner.ticket}`} />
          <JackpotStars key={`stars-${winner.ticket}`} />
        </>
      )}
      <header className="stage-header">
        <div className="brand-wrap">
          <img src="/kpmg-logo.svg" alt="KPMG" />
          <span>{appearance.brandLine}</span>
        </div>
        <div className="stage-header-actions">
          <button
            className="header-action header-action--controls"
            type="button"
            onClick={() => setControlsOpen(true)}
            aria-label="Mở bảng điều khiển"
          >
            <Settings2 size={20} />
            <span>Điều khiển</span>
            {musicPlaying && (
              <Music2
                className="playing-indicator"
                size={15}
                aria-label="Nhạc nền đang phát"
              />
            )}
          </button>
        </div>
      </header>

      <section className="show-content" aria-label="Quay số may mắn">
        <div className="show-heading">
          <p className="show-kicker">{appearance.kicker}</p>
          <h1>
            {appearance.headline} <span>{appearance.year}</span>
          </h1>
          {/* <p className="show-subtitle">Quay số may mắn</p> */}
        </div>
        <motion.div
          className={`show-reels ${rolling ? "is-rolling" : ""} ${winner ? "is-jackpot" : ""}`}
          role="img"
          aria-label={`Số vé ${winner?.ticket ?? (rolling ? "đang quay" : stopped.join(""))}`}
          animate={jackpotActive
            ? { scale: [1, 1.035, 0.99, 1.025, 1] }
            : { scale: 1 }}
          transition={jackpotActive
            ? { duration: 1.8, ease: "easeInOut", repeat: 1 }
            : { duration: 0 }}
        >
          {stopped.map((value, index) => (
            <div
              className={`show-reel ${rolling && !settled[index] ? "show-reel--rolling" : ""} ${winner ? "show-reel--won" : ""}`}
              key={index}
            >
              <span className="reel-top-shine" aria-hidden="true" />
              {rolling && reelRuns[index] ? (
                <motion.div
                  className="slot-strip"
                  key={`${reelRuns[index].id}-${index}`}
                  initial={{ y: "0%" }}
                  animate={{ y: `${-100 * (reelRuns[index].digits.length - 1) / reelRuns[index].digits.length}%` }}
                  transition={{ duration: reelRuns[index].duration, ease: [0.12, 0.64, 0.22, 1] }}
                  onAnimationComplete={() => finishReel(index)}
                  aria-hidden="true"
                >
                  {reelRuns[index].digits.map((digit, position) => (
                    <span className="slot-strip-digit" key={position}>{digit}</span>
                  ))}
                </motion.div>
              ) : (
                <motion.span
                  className="show-digit"
                  key={`${index}-${value}`}
                  animate={jackpotActive
                    ? { scale: [1, 1.1, 0.97, 1.06, 1] }
                    : { scale: 1 }}
                  transition={jackpotActive
                    ? { duration: 1.8, ease: "easeInOut", repeat: 1, delay: index * 0.08 }
                    : { duration: 0 }}
                >
                  {value}
                </motion.span>
              )}
              <span className="reel-bottom-shine" aria-hidden="true" />
            </div>
          ))}
        </motion.div>
        <div className="result-space" aria-live="polite">
          <AnimatePresence mode="wait">
            {winner ? (
              <motion.div
                className="show-winner"
                key={winner.ticket}
                initial={
                  reduceMotion ? false : { opacity: 0, y: 16, scale: 0.97 }
                }
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={reduceMotion ? undefined : { opacity: 0, y: -8 }}
                transition={
                  reduceMotion
                    ? { duration: 0 }
                    : { type: "spring", stiffness: 220, damping: 20 }
                }
              >
                <FittedWinnerTitle text={appearance.winnerLine} font={appearance.headingFont} size={appearance.winnerSize} />
              </motion.div>
            ) : (
              <motion.div
                className="show-prompt"
                key={rolling ? "rolling" : "ready"}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              >
                <span className="prompt-star">✦</span>
                {rolling
                  ? "Đang tìm chủ nhân tấm vé may mắn"
                  : entrants.length
                    ? `${available.length} vé đang chờ lượt quay`
                    : "Nạp danh sách vé để bắt đầu"}
                <span className="prompt-star">✦</span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <button
          className="show-spin"
          type="button"
          onClick={() => {
            if (entrants.length) void spin();
            else {
              setActivePanel("draw");
              setControlsOpen(true);
            }
          }}
          disabled={spinButtonState === "rolling" || spinButtonState === "exhausted"}
        >
          {spinButtonState === "rolling" ? (
            <span className="spinner-dot" />
          ) : spinButtonState === "exhausted" ? (
            <Check size={19} />
          ) : spinButtonState === "again" ? (
            <RotateCcw size={19} />
          ) : (
            <Sparkles size={19} />
          )}
          {spinButtonAppearance.label || defaultAppearance.buttons[spinButtonState].label}
        </button>
        {drawError && (
          <p className="draw-error" role="alert">
            {drawError}
          </p>
        )}
      </section>
      <div className="stage-bottom">
        <span>{appearance.footerLine}</span>
        <span>
          {entrants.length
            ? `${available.length} / ${entrants.length} vé còn lại`
            : "KPMG Đà Nẵng"}
        </span>
      </div>

      <AnimatePresence>
        {controlsOpen && (
          <motion.div
            className="controls-layer"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <button
              className="controls-backdrop"
              type="button"
              aria-label="Đóng bảng điều khiển"
              onClick={() => setControlsOpen(false)}
            />
            <motion.aside
              className="controls-panel"
              initial={reduceMotion ? false : { x: 440 }}
              animate={{ x: 0 }}
              exit={reduceMotion ? undefined : { x: 440 }}
              transition={
                reduceMotion
                  ? { duration: 0 }
                  : { type: "spring", stiffness: 260, damping: 28 }
              }
              aria-label="Bảng điều khiển MC"
            >
              <div className="panel-header">
                <div>
                  <span>Bảng điều khiển MC</span>
                  <h2>
                    {activePanel === "draw"
                      ? "Quản lý lượt quay"
                      : activePanel === "history"
                        ? "Lịch sử trúng thưởng"
                        : activePanel === "appearance"
                          ? "Chỉnh sửa giao diện"
                        : "Thiết lập hệ thống"}
                  </h2>
                </div>
                <button
                  type="button"
                  className="panel-close"
                  onClick={() => setControlsOpen(false)}
                  aria-label="Đóng bảng điều khiển"
                >
                  <X size={21} />
                </button>
              </div>
              <nav className="panel-tabs" aria-label="Các mục điều khiển">
                <button
                  type="button"
                  className={`panel-tab ${activePanel === "draw" ? "is-active" : ""}`}
                  aria-pressed={activePanel === "draw"}
                  onClick={() => setActivePanel("draw")}
                >
                  <FileSpreadsheet size={18} />
                  Quay số
                </button>
                <button
                  type="button"
                  className={`panel-tab ${activePanel === "history" ? "is-active" : ""}`}
                  aria-pressed={activePanel === "history"}
                  onClick={() => setActivePanel("history")}
                >
                  <History size={18} />
                  Lịch sử
                  {winners.length > 0 && (
                    <span className="panel-tab-count">{winners.length}</span>
                  )}
                </button>
                <button
                  type="button"
                  className={`panel-tab ${activePanel === "appearance" ? "is-active" : ""}`}
                  aria-pressed={activePanel === "appearance"}
                  onClick={() => setActivePanel("appearance")}
                >
                  <Palette size={18} />
                  Giao diện
                </button>
                <button
                  type="button"
                  className={`panel-tab ${activePanel === "system" ? "is-active" : ""}`}
                  aria-pressed={activePanel === "system"}
                  onClick={() => setActivePanel("system")}
                >
                  <Settings2 size={18} />
                  Hệ thống
                </button>
              </nav>
              <div className="panel-scroll" ref={panelScrollRef}>
                {activePanel === "draw" && (
                  <section
                    className="panel-page"
                    aria-label="Quản lý danh sách vé"
                  >
                    <div className="panel-section-title">
                      <span>01</span>
                      <h3>Danh sách vé</h3>
                      <b>{entrants.length}</b>
                    </div>
                    <div
                      className={`panel-upload ${dragging ? "is-dragging" : ""}`}
                      onDragOver={(event) => {
                        event.preventDefault();
                        setDragging(true);
                      }}
                      onDragLeave={() => setDragging(false)}
                      onDrop={handleDrop}
                    >
                      <input
                        ref={inputRef}
                        type="file"
                        accept=".xlsx,.xls,.csv"
                        aria-label="Chọn file Excel danh sách vé"
                        onChange={(event) =>
                          void readFile(event.target.files?.[0])
                        }
                      />
                      <FileSpreadsheet size={26} />
                      <strong>{fileName || "Nạp file Excel"}</strong>
                      <p>Kéo thả hoặc chọn file .xlsx, .xls, .csv</p>
                      <Button
                        variant="secondary"
                        onClick={() => inputRef.current?.click()}
                        disabled={rolling}
                      >
                        <Upload size={16} /> Chọn file
                      </Button>
                    </div>
                    <button
                      type="button"
                      className="panel-link"
                      onClick={() => void downloadTemplate()}
                    >
                      Tải file mẫu có cột STT, Số vé{" "}
                      <ChevronDown size={15} />
                    </button>
                    {errors.length > 0 && (
                      <div className="panel-error" role="alert">
                        <strong>Kiểm tra lại file</strong>
                        {errors.slice(0, 5).map((error) => (
                          <p key={error}>{error}</p>
                        ))}
                      </div>
                    )}
                    {notice && !errors.length && (
                      <p className="panel-notice" role="status">
                        <Check size={16} />
                        {notice}
                      </p>
                    )}
                    <div className="panel-stats">
                      <div>
                        <strong>{entrants.length}</strong>
                        <span>Vé đã nạp</span>
                      </div>
                      <div>
                        <strong>{available.length}</strong>
                        <span>Vé còn lại</span>
                      </div>
                      <div>
                        <strong>{winners.length}</strong>
                        <span>Đã trúng</span>
                      </div>
                    </div>
                    {entrants.length > 0 && currentAudit && (
                      <p className="panel-audit-hash">
                        <Check size={15} /> Mã file SHA-256:{" "}
                        <code title={currentAudit.fileSha256}>
                          {currentAudit.fileSha256.slice(0, 16)}…
                        </code>
                      </p>
                    )}
                    <p className="panel-page-note">
                      Phiên quay được lưu trên trình duyệt. File có dòng lỗi sẽ
                      không được dùng để quay.
                    </p>
                  </section>
                )}
                {activePanel === "history" && (
                  <section
                    className="panel-page panel-page--history"
                    aria-label="Lịch sử trúng thưởng"
                  >
                    <div className="panel-section-title">
                      <h3>Vé đã trúng</h3>
                      <b>{winners.length}</b>
                    </div>
                    <div className="panel-history">
                      {winners.length ? (
                        winners.map((item, index) => (
                          <div
                            className="panel-history-row"
                            key={`${item.ticket}-${item.wonAt}`}
                          >
                            <span>
                              {String(winners.length - index).padStart(2, "0")}
                            </span>
                            <div>
                              <strong>Vé {item.ticket}</strong>
                              <small>
                                STT {item.id} · {item.wonAt}
                              </small>
                            </div>
                            <Check size={16} />
                          </div>
                        ))
                      ) : (
                        <p>Chưa có kết quả quay.</p>
                      )}
                    </div>
                    {winners.length > 0 && (
                      <button
                        type="button"
                        className="panel-reset"
                        onClick={() => {
                          if (
                            window.confirm("Đặt lại toàn bộ lượt trúng thưởng?")
                          )
                            resetDraw();
                        }}
                        disabled={rolling}
                      >
                        <RotateCcw size={15} /> Đặt lại lịch sử quay
                      </button>
                    )}
                    {auditSessions.length > 0 && (
                      <div className="panel-audit-export">
                        <div>
                          <strong>Nhật ký kiểm chứng</strong>
                          <small>
                            {auditSessions.length} phiên import, gồm danh sách
                            vé, mã SHA-256 và từng kết quả.
                          </small>
                        </div>
                        <Button
                          variant="secondary"
                          onClick={downloadAudit}
                          disabled={rolling}
                        >
                          <Download size={15} /> Tải nhật ký
                        </Button>
                      </div>
                    )}
                    {auditStorageError && (
                      <p className="panel-music-error" role="alert">
                        {auditStorageError}
                      </p>
                    )}
                  </section>
                )}
                {activePanel === "appearance" && (
                  <section className="panel-page panel-page--appearance" aria-label="Chỉnh sửa giao diện sân khấu">
                    <p className="panel-page-note appearance-intro">
                      Tùy chỉnh màn hình trình chiếu. Nội dung, màu và ảnh nền được lưu trên thiết bị này.
                    </p>

                    <div className="panel-section-title">
                      <h3>Chuyển giao giao diện</h3>
                    </div>
                    <div className="appearance-transfer">
                      <p>Lưu giao diện thành file ZIP để dùng trên thiết bị khác. Gồm nội dung, font, màu, hiệu ứng và ảnh nền tùy chỉnh.</p>
                      <input
                        ref={appearanceInputRef}
                        type="file"
                        accept=".zip,application/zip"
                        aria-label="Chọn file ZIP giao diện"
                        onChange={(event) => void importAppearanceBundle(event.target.files?.[0])}
                      />
                      <div className="appearance-transfer-actions">
                        <Button variant="secondary" disabled={bundleBusy || backgroundBusy} onClick={() => void exportAppearance()}>
                          <Download size={15} /> Xuất giao diện
                        </Button>
                        <Button variant="secondary" disabled={bundleBusy || backgroundBusy || rolling} onClick={() => appearanceInputRef.current?.click()}>
                          <Upload size={15} /> Nhập giao diện
                        </Button>
                      </div>
                      <small>Không bao gồm nhạc nền, danh sách vé và lịch sử quay.</small>
                      {bundleError && <p className="panel-music-error" role="alert">{bundleError}</p>}
                      {bundleNotice && <p className="appearance-transfer-notice" role="status">{bundleNotice}</p>}
                      {bundlePreview && (
                        <div className="appearance-transfer-review" aria-label="Xem trước giao diện nhập">
                          <div className="appearance-transfer-stage" style={{
                            backgroundImage: bundlePreview.imageUrl ? `url(${bundlePreview.imageUrl})` : undefined,
                            color: bundlePreview.appearance.titleColor,
                            fontFamily: stageFonts[bundlePreview.appearance.headingFont],
                          }}>
                            <span style={{ color: bundlePreview.appearance.secondaryColor }}>{bundlePreview.appearance.kicker}</span>
                            <strong>{bundlePreview.appearance.headline} <em style={{ color: bundlePreview.appearance.accentColor }}>{bundlePreview.appearance.year}</em></strong>
                          </div>
                          <strong className="appearance-transfer-name">{bundlePreview.fileName}</strong>
                          <small>{bundlePreview.background ? `Ảnh nền: ${bundlePreview.background.name}` : "Ảnh nền mặc định"} · Hiệu ứng: {bundlePreview.appearance.motionMode === "on" ? "luôn bật" : bundlePreview.appearance.motionMode === "off" ? "tắt" : "theo thiết bị"}</small>
                          <div className="appearance-transfer-actions">
                            <Button disabled={bundleBusy || rolling} onClick={() => void applyAppearanceBundle()}><Check size={15} /> Áp dụng giao diện</Button>
                            <button type="button" className="appearance-text-button" disabled={bundleBusy} onClick={() => setBundlePreview(null)}>Hủy</button>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="panel-section-title appearance-section-title">
                      <h3>Hiển thị sân khấu</h3>
                    </div>
                    <div className="panel-system-card">
                      <div>
                        <strong>Toàn màn hình</strong>
                        <small>Ẩn thanh trình duyệt khi trình chiếu.</small>
                      </div>
                      <Button variant="secondary" onClick={() => void toggleFullscreen()}>
                        {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
                        {isFullscreen ? "Thoát" : "Bật"}
                      </Button>
                    </div>
                    {systemError && <p className="panel-music-error" role="alert">{systemError}</p>}

                    <div className="panel-section-title appearance-section-title">
                      <h3>Hiệu ứng trình chiếu</h3>
                    </div>
                    <div className="appearance-motion-card">
                      <label className="appearance-field">
                        <span>Chế độ chuyển động</span>
                        <select
                          value={appearance.motionMode}
                          onChange={(event) => updateAppearance("motionMode", event.target.value as Appearance["motionMode"])}
                          disabled={rolling}
                        >
                          <option value="system">Theo cài đặt thiết bị</option>
                          <option value="on">Luôn bật hiệu ứng</option>
                          <option value="off">Tắt hiệu ứng</option>
                        </select>
                      </label>
                      <p>
                        {appearance.motionMode === "system" && systemReduceMotion
                          ? "Thiết bị đang bật Giảm chuyển động. Chọn “Luôn bật hiệu ứng” để quay cuộn, sao và pháo hoa xuất hiện."
                          : appearance.motionMode === "on"
                            ? "Hiệu ứng quay, sao và pháo hoa sẽ chạy cả khi thiết bị bật Giảm chuyển động."
                            : appearance.motionMode === "off"
                              ? "Số trúng sẽ hiện trực tiếp, không chạy hiệu ứng."
                              : "Hiệu ứng sẽ chạy theo cài đặt chuyển động của thiết bị."}
                      </p>
                    </div>

                    <div className="panel-section-title panel-section-title--music">
                      <h3>Nhạc nền</h3>
                    </div>
                    <div className="panel-music">
                      <input
                        ref={musicInputRef}
                        type="file"
                        accept="audio/*,.mp3,.wav,.ogg,.m4a,.aac"
                        aria-label="Chọn file nhạc nền"
                        onChange={(event) => importMusic(event.target.files?.[0])}
                      />
                      <div className="panel-music-file">
                        <span className="panel-music-icon"><Music2 size={21} /></span>
                        <div>
                          <strong>{musicName || "Chưa chọn bài nhạc"}</strong>
                          <small>{musicUrl ? "Phát lặp khi bài hát kết thúc" : "Chọn nhạc từ thiết bị của MC"}</small>
                        </div>
                      </div>
                      <div className="panel-music-actions">
                        <Button variant="secondary" onClick={() => musicInputRef.current?.click()}>
                          <Upload size={15} /> {musicUrl ? "Đổi nhạc" : "Chọn nhạc"}
                        </Button>
                        {musicUrl && (
                          <>
                            <Button variant="secondary" onClick={() => void toggleMusic()}>
                              {musicPlaying ? <Pause size={15} /> : <Play size={15} />}
                              {musicPlaying ? "Tạm dừng" : "Phát nhạc"}
                            </Button>
                            <button type="button" className="panel-music-remove" onClick={removeMusic} aria-label="Gỡ nhạc nền">
                              <X size={17} />
                            </button>
                          </>
                        )}
                      </div>
                      {musicUrl && (
                        <label className="panel-volume">
                          <span><Volume2 size={16} /> Âm lượng</span>
                          <input
                            type="range"
                            min="0"
                            max="100"
                            value={Math.round(musicVolume * 100)}
                            onChange={(event) => setMusicVolume(Number(event.target.value) / 100)}
                          />
                          <b>{Math.round(musicVolume * 100)}%</b>
                        </label>
                      )}
                      {musicError && <p className="panel-music-error" role="alert">{musicError}</p>}
                    </div>

                    <div className="panel-section-title appearance-section-title">
                      <h3>Ảnh nền sân khấu</h3>
                    </div>
                    <div className="appearance-background-card">
                      <div
                        className="appearance-background-preview"
                        style={backgroundUrl ? { backgroundImage: `url(${backgroundUrl})` } : undefined}
                        role="img"
                        aria-label={backgroundName ? `Ảnh nền ${backgroundName}` : "Ảnh nền mặc định"}
                      />
                      <strong>{backgroundName || "Ảnh nền mặc định"}</strong>
                      <small>Ảnh ngang JPG, PNG, WebP hoặc AVIF · tối đa 15 MB</small>
                      <input
                        ref={backgroundInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/avif"
                        aria-label="Chọn ảnh nền sân khấu"
                        onChange={(event) => void importBackground(event.target.files?.[0])}
                      />
                      <div className="appearance-background-actions">
                        <Button variant="secondary" disabled={backgroundBusy} onClick={() => backgroundInputRef.current?.click()}>
                          <Upload size={15} /> {backgroundBusy ? "Đang lưu ảnh" : "Đổi ảnh nền"}
                        </Button>
                        {backgroundName && (
                          <button className="appearance-text-button" type="button" disabled={backgroundBusy} onClick={() => void resetAppearanceBackground()}>
                            Dùng ảnh mặc định
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="panel-section-title appearance-section-title">
                      <h3>Nội dung trên màn hình</h3>
                    </div>
                    <div className="appearance-fields">
                      {appearanceTextFields.map((field) => (
                        <label className="appearance-field" key={field.key}>
                          <span>{field.label}</span>
                          <input
                            type="text"
                            value={appearance[field.key]}
                            maxLength={field.maxLength}
                            onChange={(event) => updateAppearance(field.key, event.target.value)}
                          />
                        </label>
                      ))}
                    </div>

                    <div className="panel-section-title appearance-section-title">
                      <h3>Kiểu chữ</h3>
                    </div>
                    <div className="appearance-fields">
                      <label className="appearance-field">
                        <span>Font tiêu đề</span>
                        <select value={appearance.headingFont} onChange={(event) => updateAppearance("headingFont", event.target.value as Appearance["headingFont"])}>
                          {fontOptions.map((font) => <option value={font.value} key={font.value}>{font.label}</option>)}
                        </select>
                      </label>
                      <label className="appearance-field">
                        <span>Font các dòng chữ khác</span>
                        <select value={appearance.bodyFont} onChange={(event) => updateAppearance("bodyFont", event.target.value as Appearance["bodyFont"])}>
                          {fontOptions.map((font) => <option value={font.value} key={font.value}>{font.label}</option>)}
                        </select>
                      </label>
                      <div className="appearance-font-preview" style={{ fontFamily: stageFonts[appearance.headingFont] }} aria-label="Xem trước font tiêu đề">
                        Chúc mừng · Lucky Draw 2026
                      </div>
                    </div>

                    <div className="panel-section-title appearance-section-title">
                      <h3>Cỡ chữ</h3>
                    </div>
                    <p className="panel-page-note appearance-size-note">100% là cỡ mặc định. Lời chúc dài tự thu nhỏ để nằm gọn trên màn hình.</p>
                    <div className="appearance-sizes">
                      {appearanceSizeFields.map((field) => (
                        <label className="appearance-size" key={field.key}>
                          <span>{field.label}</span>
                          <input type="range" min={field.min} max={field.max} step="5" value={appearance[field.key]} onChange={(event) => updateAppearance(field.key, Number(event.target.value))} />
                          <output>{appearance[field.key]}%</output>
                        </label>
                      ))}
                    </div>

                    <div className="panel-section-title appearance-section-title">
                      <h3>Màu sắc</h3>
                    </div>
                    <div className="appearance-colors">
                      {([
                        ["titleColor", "Tiêu đề"],
                        ["secondaryColor", "Chữ phụ"],
                        ["accentColor", "Điểm nhấn"],
                      ] as const).map(([key, label]) => (
                        <label className="appearance-color" key={key}>
                          <span>{label}</span>
                          <code>{appearance[key].toUpperCase()}</code>
                          <input type="color" value={appearance[key]} onChange={(event) => updateAppearance(key, event.target.value)} aria-label={`Chọn màu ${label.toLowerCase()}`} />
                        </label>
                      ))}
                    </div>
                    <div className="panel-section-title appearance-section-title">
                      <h3>Nút quay theo trạng thái</h3>
                    </div>
                    <label className="appearance-field">
                      <span>Trường hợp đang chỉnh</span>
                      <select value={editingButtonState} onChange={(event) => setEditingButtonState(event.target.value as SpinButtonState)}>
                        {buttonStateOptions.map((option) => <option value={option.value} key={option.value}>{option.label}</option>)}
                      </select>
                    </label>
                    <div className="appearance-button-editor">
                      <label className="appearance-field">
                        <span>Nội dung nút</span>
                        <input type="text" maxLength={40} value={appearance.buttons[editingButtonState].label} onChange={(event) => updateButtonAppearance(editingButtonState, "label", event.target.value)} />
                      </label>
                      <div className="appearance-colors">
                        {([
                          ["background", "Màu nền nút"],
                          ["text", "Màu chữ nút"],
                        ] as const).map(([key, label]) => (
                          <label className="appearance-color" key={key}>
                            <span>{label}</span>
                            <code>{appearance.buttons[editingButtonState][key].toUpperCase()}</code>
                            <input type="color" value={appearance.buttons[editingButtonState][key]} onChange={(event) => updateButtonAppearance(editingButtonState, key, event.target.value)} aria-label={label} />
                          </label>
                        ))}
                      </div>
                      <div className="appearance-button-preview-label">Xem trước</div>
                      <div className="appearance-button-preview">
                        <span style={{ background: appearance.buttons[editingButtonState].background, color: appearance.buttons[editingButtonState].text, fontSize: `calc(16px * ${appearance.buttonSize / 100})` }}>
                          {appearance.buttons[editingButtonState].label || defaultAppearance.buttons[editingButtonState].label}
                        </span>
                      </div>
                    </div>
                    {backgroundError && <p className="panel-music-error" role="alert">{backgroundError}</p>}
                    {appearanceStorageError && <p className="panel-music-error" role="alert">{appearanceStorageError}</p>}
                    <button className="appearance-reset" type="button" disabled={backgroundBusy} onClick={() => void resetAppearance()}>
                      <RotateCcw size={15} /> Khôi phục toàn bộ giao diện mặc định
                    </button>
                  </section>
                )}
                {activePanel === "system" && (
                  <section
                    className="panel-page panel-page--system"
                    aria-label="Thiết lập hệ thống"
                  >
                    <div className="panel-section-title panel-section-title--data">
                      <h3>Dữ liệu phiên quay</h3>
                    </div>
                    <p className="panel-page-note">
                      Xóa danh sách sẽ kết thúc phiên quay hiện tại. Nhật ký vẫn
                      được giữ để tải về.
                    </p>
                    <button
                      type="button"
                      className="panel-clear"
                      disabled={!entrants.length || rolling}
                      onClick={() => {
                        if (
                          window.confirm(
                            "Xóa danh sách vé và kết quả đang hiển thị? Nhật ký kiểm chứng vẫn được giữ.",
                          )
                        ) {
                          appendAuditEvent({
                            type: "clear",
                            at: new Date().toISOString(),
                            previousWinnerCount: winners.length,
                          });
                          setEntrants([]);
                          setWinners([]);
                          setWinner(null);
                          setCelebrateTicket(null);
                          setStopped([0, 0, 0, 0]);
                          setFileName("");
                          setNotice("");
                          setErrors([]);
                          setActivePanel("draw");
                        }
                      }}
                    >
                      <RotateCcw size={15} /> Xóa danh sách vé
                    </button>
                    <button
                      type="button"
                      className="panel-clear panel-clear--audit"
                      disabled={
                        Boolean(entrants.length) || !auditSessions.length
                      }
                      onClick={() => {
                        if (
                          window.confirm(
                            "Xóa vĩnh viễn toàn bộ nhật ký kiểm chứng đã lưu trên trình duyệt?",
                          )
                        )
                          setAuditSessions([]);
                      }}
                    >
                      <X size={15} /> Xóa nhật ký đã lưu
                    </button>
                  </section>
                )}
              </div>
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}

export default App;
