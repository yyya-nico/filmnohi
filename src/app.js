import samplePhoto from "./sample.jpg";
import { blurPhotoPixels } from "./blur.js";
import { readCaptureDate } from "./capture-date.js";

const glyphs = {
  "0": [
    ".###.",
    "#...#",
    "#...#",
    "#...#",
    "#...#",
    "#...#",
    ".###."
  ],
  "1": [
    "..#..",
    ".##..",
    "..#..",
    "..#..",
    "..#..",
    "..#..",
    ".###."
  ],
  "2": [
    ".###.",
    "#...#",
    "....#",
    "..##.",
    ".#...",
    "#....",
    "#####"
  ],
  "3": [
    ".###.",
    "#...#",
    "....#",
    ".###.",
    "....#",
    "#...#",
    ".###."
  ],
  "4": [
    "...#.",
    "..##.",
    ".#.#.",
    "#..#.",
    "#####",
    "...#.",
    "...#."
  ],
  "5": [
    "#####",
    "#....",
    "####.",
    "....#",
    "....#",
    "#...#",
    ".###."
  ],
  "6": [
    "..##.",
    ".#...",
    "#....",
    "####.",
    "#...#",
    "#...#",
    ".###."
  ],
  "7": [
    "#####",
    "....#",
    "...#.",
    "..#..",
    ".#...",
    ".#...",
    ".#..."
  ],
  "8": [
    ".###.",
    "#...#",
    "#...#",
    ".###.",
    "#...#",
    "#...#",
    ".###."
  ],
  "9": [
    ".###.",
    "#...#",
    "#...#",
    ".####",
    "....#",
    "...#.",
    ".##.."
  ],
  "'": [
    "##",
    "##",
    ".#",
    "#.",
    "..",
    "..",
    ".."
  ],
  "年": [
    ".#...",
    ".####",
    "#..#.",
    ".####",
    ".#.#.",
    "#####",
    "...#."
  ],
  "月": [
    ".####",
    ".#..#",
    ".####",
    ".#..#",
    ".####",
    ".#..#",
    "#...#"
  ],
  "日": [
    ".####",
    ".#..#",
    ".#..#",
    ".####",
    ".#..#",
    ".#..#",
    ".####"
  ],
  " ": [
    "....."
  ]
};

const byId = (id) => document.getElementById(id);
const preview = byId("preview");
const upload = byId("upload");
const fileInput = byId("file");
const originalButton = byId("original");
const editedButton = byId("edited");
const strength = byId("strength");
const blur = byId("blur");
const stampEnabled = byId("stamp-enabled");
const stampText = byId("stamp-text");
const calendar = byId("calendar-date");
const share = byId("share");
const copyImage = byId("copy-image");
const shareDialog = byId("share-dialog");
const desktopShare = byId("desktop-share");
const imageForX = byId("image-for-x");
const shareHint = byId("share-hint");
const shareCopyText = byId("share-copy-text");
const shareImage = byId("share-image");
const shareOnX = byId("share-on-x");
const systemShare = byId("system-share");
const systemShareText = byId("system-share-text");
const pageUrl = new URL(location.pathname, location.origin);
const shareMessage = `フィルムの日で写真を加工しました。\n${pageUrl.href} #フィルムの日 `;
const save = byId("save");
const presetButtons = [...document.querySelectorAll("[data-preset]")];

const tones = {
  vignette: { saturation: 0.7, contrast: 1, lift: [0, 0, 0], gain: [1, 1, 1], vignette: 0.82 },
  warm: { saturation: 0.8, contrast: 0.87, lift: [18, 12, 3], gain: [1.04, 0.99, 0.86] },
  cool: { saturation: 0.69, contrast: 0.91, lift: [4, 14, 19], gain: [0.88, 1.00, 1.04] },
  mono: { saturation: 0, contrast: 1.1, lift: [8, 8, 8], gain: [0.98, 0.98, 0.98] }
};

let image;
let filename;
let requestId = 0;
let stampRevision = 0;
let queuedFrame = 0;
const defaultPreset = "vignette";
let currentPreset = defaultPreset;
let showOriginal = false;

function setNotice(id, message) {
  const notice = byId(id);
  notice.textContent = message;
  notice.hidden = !message;
}

function photoCrop() {
  const { naturalWidth, naturalHeight } = image;
  const ratio = naturalHeight > naturalWidth ? 89 / 127 : 127 / 89;
  const width = Math.min(naturalWidth, naturalHeight * ratio);
  const height = Math.min(naturalHeight, naturalWidth / ratio);
  return [(naturalWidth - width) / 2, (naturalHeight - height) / 2, width, height];
}

function dimensions([, , cropWidth, cropHeight], limit) {
  const scale = Math.min(1, limit / Math.max(cropWidth, cropHeight));
  return [
    Math.max(1, Math.round(cropWidth * scale)),
    Math.max(1, Math.round(cropHeight * scale))
  ];
}

function applyTone(context, width, height, tone, amount) {
  const pixels = context.getImageData(0, 0, width, height);
  const { data } = pixels;
  for (let index = 0; index < data.length; index += 4) {
    const luminance = 0.2126 * data[index] + 0.7152 * data[index + 1] + 0.0722 * data[index + 2];
    for (let channel = 0; channel < 3; channel++) {
      const original = data[index + channel];
      const mixed = luminance + (original - luminance) * tone.saturation;
      const adjusted = ((mixed - 128) * tone.contrast + 128) * tone.gain[channel] + tone.lift[channel];
      data[index + channel] = original + (Math.max(0, Math.min(255, adjusted)) - original) * amount;
    }
  }
  context.putImageData(pixels, 0, 0);
}

function drawVignette(context, width, height, opacity) {
  context.save();
  // Normalize each axis so the falloff reaches the corners equally in either orientation.
  context.translate(width / 2, height / 2);
  context.scale(width / 2, height / 2);
  const shade = context.createRadialGradient(0, 0, 0, 0, 0, Math.SQRT2);
  shade.addColorStop(0.45, "transparent");
  shade.addColorStop(0.75, `rgba(0, 0, 0, ${opacity * 0.35})`);
  shade.addColorStop(1, `rgba(0, 0, 0, ${opacity})`);
  context.fillStyle = shade;
  context.fillRect(-1, -1, 2, 2);
  context.restore();
}

function drawPhoto(context, crop, width, height, radius) {
  if (radius < 0.15) {
    context.drawImage(image, ...crop, 0, 0, width, height);
    return;
  }

  if ("filter" in context) {
    // Draw beyond the canvas edges so the blur does not fade to the background.
    const inset = Math.ceil(radius * 3);
    const scale = 1 + 2 * inset / Math.min(width, height);
    context.save();
    context.filter = "blur(" + radius + "px)";
    context.drawImage(image, ...crop, (1 - scale) * width / 2, (1 - scale) * height / 2, scale * width, scale * height);
    context.restore();
    return;
  }

  context.drawImage(image, ...crop, 0, 0, width, height);
  const pixels = context.getImageData(0, 0, width, height);
  blurPhotoPixels(pixels, radius);
  context.putImageData(pixels, 0, 0);
}

function stampValue() {
  return stampText.value.normalize("NFKC").replace(/[’‘]/g, "'");
}

function fillStampDot(context, x, y, halfWidth, halfHeight) {
  context.beginPath();
  context.roundRect(x - halfWidth, y - halfHeight, 2 * halfWidth, 2 * halfHeight,
    Math.min(halfWidth, halfHeight) * 0.34);
  context.fill();
}

function createStampLayer(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext("2d");
}

function drawBlurredStampLayer(context, layer, radius) {
  if ("filter" in context) {
    context.save();
    context.filter = `blur(${radius}px)`;
    context.drawImage(layer, 0, 0);
    context.restore();
    return;
  }

  // Approximate a Gaussian on browsers without Canvas filters using weighted copies.
  const blurred = createStampLayer(layer.width, layer.height);
  const weights = [1, 4, 6, 4, 1];
  blurred.globalCompositeOperation = "lighter";
  weights.forEach((weightY, y) => {
    weights.forEach((weightX, x) => {
      blurred.globalAlpha = weightX * weightY / 256;
      blurred.drawImage(layer, (x - 2) * radius, (y - 2) * radius);
    });
  });
  context.drawImage(blurred.canvas, 0, 0);
}

function drawStamp(context, width, height, value) {
  const bitmaps = [...value].map((char) => glyphs[char] ?? glyphs[" "]);
  const columns = bitmaps.reduce((sum, rows) => sum + rows[0].length + 1, 0);
  if (!columns) return;

  const portrait = height > width;
  const landscapeWidth = portrait ? height : width;
  const landscapeHeight = portrait ? width : height;
  // Keep the reference height and margins, with the same base pitch on both axes.
  const referenceScale = Math.min(landscapeWidth / 1776, landscapeHeight / 1168);
  const pitch = 5.2 * referenceScale;
  const startX = landscapeWidth * 0.897 - (columns - 0.8) * pitch;
  const startY = landscapeHeight * 0.918 - 6.67 * pitch;
  // Radii in pixels at 1776 × 1168. Scale with the dots for preview and export.
  const contourBlurPx = 1;
  const coreBlurPx = 0.55;
  const contourBlur = contourBlurPx * referenceScale;
  const coreBlur = coreBlurPx * referenceScale;
  const padding = Math.ceil(pitch + 3 * Math.max(contourBlur, coreBlur));
  const layerWidth = Math.ceil(columns * pitch) + 2 * padding;
  const layerHeight = Math.ceil(7 * pitch) + 2 * padding;
  const contour = createStampLayer(layerWidth, layerHeight);
  const core = createStampLayer(layerWidth, layerHeight);
  const dotWidthScale = 0.94;
  const outerExtent = 1.15;
  const extentFalloff = 0.68;
  const middleExtent = outerExtent - extentFalloff * 0.5;
  const widthChange = dotWidthScale - 1;
  const glyphPitchX = pitch + 2 * 0.635 * pitch * middleExtent * widthChange;
  core.fillStyle = "rgb(236, 213, 126)";
  let offset = 0;

  for (const rows of bitmaps) {
    rows.forEach((row, y) => {
      [...row].forEach((pixel, x) => {
        if (pixel !== "#") return;
        const variation = ((offset + x) * 13 + y * 17) % 11 / 10;
        const halfSize = 0.6 + variation * 0.07;
        const anchorExtent = halfSize * middleExtent;
        const dotX = padding + (offset + (6 - y) * 0.09 + variation * 0.11
          + anchorExtent * widthChange) * pitch + x * glyphPitchX;
        const dotY = padding + (y + variation * 0.09) * pitch;
        fillStampDot(core, dotX, dotY,
          anchorExtent * pitch * dotWidthScale * 0.5, anchorExtent * pitch * 0.5);

        const peakOpacity = 0.83 + variation * 0.15;
        let previousOpacity = 0;
        for (let layer = 1; layer <= 16; layer++) {
          const progress = layer / 16;
          const extent = halfSize * (outerExtent - extentFalloff * progress);
          const opacity = peakOpacity * progress ** 1.08;
          const alpha = (opacity - previousOpacity) / (1 - previousOpacity);
          const red = Math.round(206 + 30 * progress);
          const green = Math.round(162 + 51 * progress);
          const blue = Math.round(63 + 63 * progress);
          contour.fillStyle = `rgba(${red}, ${green}, ${blue}, ${alpha})`;
          fillStampDot(contour, dotX, dotY, extent * pitch * dotWidthScale, extent * pitch);
          previousOpacity = opacity;
        }
      });
    });
    offset += rows[0].length + 1;
  }

  const stamp = createStampLayer(layerWidth, layerHeight);
  drawBlurredStampLayer(stamp, core.canvas, coreBlur);
  drawBlurredStampLayer(stamp, contour.canvas, contourBlur);
  stamp.globalAlpha = 0.25;
  stamp.drawImage(contour.canvas, 0, 0);

  context.save();
  if (portrait) {
    // Rotate the stamp around the photo so the lower-right lands at the lower-left.
    context.translate(width, 0);
    context.rotate(Math.PI / 2);
  }
  context.drawImage(stamp.canvas, startX - padding, startY - padding);
  context.restore();
}

function render(canvas, limit, original = false) {
  const crop = photoCrop();
  const [width, height] = dimensions(crop, limit);
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { alpha: false, willReadFrequently: true });
  context.fillStyle = "#fff";
  context.fillRect(0, 0, width, height);
  context.imageSmoothingQuality = "high";
  const radius = original ? 0 : Math.min(width, height) * 0.016 * (Number(blur.value) / 100);
  drawPhoto(context, crop, width, height, radius);
  if (original) return;
  const tone = tones[currentPreset];
  const amount = Number(strength.value) / 100;
  if (tone && amount > 0) {
    applyTone(context, width, height, tone, amount);
    if (tone.vignette) drawVignette(context, width, height, tone.vignette * amount);
  }
  if (stampEnabled.checked) drawStamp(context, width, height, stampValue());
}

function refreshControls() {
  for (const button of presetButtons) {
    button.setAttribute("aria-pressed", String(button.dataset.preset === currentPreset));
  }
  strength.disabled = currentPreset === "none";
  byId("strength-value").value = strength.value + "%";
  byId("blur-value").value = blur.value + "%";
  byId("stamp-settings").disabled = !stampEnabled.checked;
  const unsupported = [...new Set([...stampValue()].filter((char) => !Object.hasOwn(glyphs, char)))];
  setNotice("stamp-status", stampEnabled.checked && unsupported.length
    ? "印字できない文字 " + unsupported.join("、") : "");
  originalButton.setAttribute("aria-pressed", String(showOriginal));
  editedButton.setAttribute("aria-pressed", String(!showOriginal));
  preview.setAttribute("aria-label", showOriginal ? "元画像のプレビュー" : "加工後のプレビュー");
}

function refreshPreview() {
  refreshControls();
  if (!image || queuedFrame) return;
  queuedFrame = requestAnimationFrame(() => {
    queuedFrame = 0;
    render(preview, 1200, showOriginal);
  });
}

function updateEdit() {
  showOriginal = false;
  setNotice("copy-status", "");
  refreshPreview();
}

async function loadPhoto(url, name, { sample = false, file, cleanup = () => {} } = {}) {
  const request = ++requestId;
  const stampRevisionAtUpload = stampRevision;
  const next = new Image();
  setNotice("source-status", "画像を読み込んでいます…");
  try {
    next.src = url;
    const [, captureDate] = await Promise.all([next.decode(), file && readCaptureDate(file)]);
    if (request !== requestId) return;
    image = next;
    filename = name;
    if (captureDate && stampRevision === stampRevisionAtUpload) {
      calendar.value = captureDate;
      updateStampFromCalendar();
    }
    byId("photo-print").classList.toggle("portrait", image.naturalHeight > image.naturalWidth);
    byId("filename").textContent = name;
    const [width, height] = dimensions(photoCrop(), 4096);
    byId("resolution").textContent = width + " × " + height + " px";
    if (!sample && share.disabled) {
      copyImage.disabled = share.disabled = save.disabled = false;
    }
    originalButton.disabled = false;
    editedButton.disabled = false;
    setNotice("source-status", "");
    setNotice("save-status", "");
    updateEdit();
  } catch {
    if (request === requestId) {
      setNotice("source-status", "画像を開けませんでした。JPEG、PNG、WebPなどを選んでください。");
    }
  } finally {
    cleanup();
  }
}

function openFile(file) {
  if (!file) return;
  const url = URL.createObjectURL(file);
  loadPhoto(url, file.name, { file, cleanup: () => URL.revokeObjectURL(url) });
}

const browserNotice = byId("browser-notice");
const browserNoticeStorageKey = "film-no-hi:browser-notice-dismissed";
let browserNoticeDismissed = false;
try {
  browserNoticeDismissed = localStorage.getItem(browserNoticeStorageKey) === "true";
} catch {
  // Show the notice when browser storage is unavailable.
}

if (!browserNoticeDismissed) {
  browserNotice.hidden = false;
  upload.setAttribute("aria-describedby", "browser-note");
}

byId("dismiss-browser-notice").addEventListener("click", () => {
  browserNotice.hidden = true;
  upload.removeAttribute("aria-describedby");
  upload.focus();
  try {
    localStorage.setItem(browserNoticeStorageKey, "true");
  } catch {
    // The notice stays hidden on this page even if storage is unavailable.
  }
});

upload.addEventListener("click", () => fileInput.click());
fileInput.addEventListener("change", () => {
  openFile(fileInput.files[0]);
  fileInput.value = "";
});

upload.addEventListener("dragover", (event) => {
  event.preventDefault();
  event.dataTransfer.dropEffect = "copy";
  upload.classList.add("dragging");
});
upload.addEventListener("dragleave", (event) => {
  if (!upload.contains(event.relatedTarget)) upload.classList.remove("dragging");
});
upload.addEventListener("drop", (event) => {
  event.preventDefault();
  upload.classList.remove("dragging");
  openFile(event.dataTransfer.files[0]);
});

for (const button of presetButtons) {
  button.addEventListener("click", () => {
    currentPreset = button.dataset.preset;
    updateEdit();
  });
}

originalButton.addEventListener("click", () => {
  showOriginal = true;
  refreshPreview();
});
editedButton.addEventListener("click", updateEdit);
strength.addEventListener("input", updateEdit);
blur.addEventListener("input", updateEdit);
stampEnabled.addEventListener("change", updateEdit);
stampText.addEventListener("input", () => {
  stampRevision++;
  calendar.value = "";
  updateEdit();
});

function updateStampFromCalendar() {
  const [year, month, day] = calendar.value.split("-");
  stampText.value = "'" + year.slice(-2) + "年" + String(Number(month)).padStart(2, " ")
    + "月" + String(Number(day)).padStart(2, " ") + "日";
}

calendar.addEventListener("change", () => {
  stampRevision++;
  if (!calendar.value || !calendar.validity.valid) return;
  updateStampFromCalendar();
  updateEdit();
});

byId("reset").addEventListener("click", () => {
  currentPreset = defaultPreset;
  strength.value = strength.defaultValue;
  blur.value = blur.defaultValue;
  stampEnabled.checked = stampEnabled.defaultChecked;
  setNotice("save-status", "");
  updateEdit();
});

async function encodePhoto(type, quality) {
  const canvas = document.createElement("canvas");
  try {
    render(canvas, 4096);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, type, quality));
    if (!blob || blob.type !== type) throw new Error(`Image encoding failed: ${type}`);
    return blob;
  } finally {
    canvas.width = canvas.height = 1;
  }
}

function photoExportName() {
  const name = filename === "サンプル写真" ? "film-no-hi" : filename.replace(/\.[^.]+$/, "");
  return name + "-film.jpg";
}

async function copyEditedPhoto() {
  const png = encodePhoto("image/png");
  try {
    await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
  } finally {
    // Handle an encoding failure even if the browser rejects the write first.
    await png;
  }
}

let canCopyImage = typeof navigator.clipboard?.write === "function"
  && typeof ClipboardItem === "function"
  && (ClipboardItem.supports?.("image/png") ?? true);

function updateImageActions() {
  copyImage.hidden = !canCopyImage;
  const label = canCopyImage ? "画像をコピー" : "画像を保存";
  imageForX.textContent = shareImage.textContent = label;
  shareHint.textContent = canCopyImage
    ? "投稿欄に画像を貼り付けてください。"
    : "保存した画像を投稿欄に添付してください。";
}

async function copyPhoto(button, statusId) {
  if (!image || button.disabled || !canCopyImage) return;
  button.disabled = true;
  setNotice(statusId, "画像を準備しています…");
  try {
    await copyEditedPhoto();
    setNotice(statusId, "画像をコピーしました。");
  } catch {
    canCopyImage = false;
    updateImageActions();
    setNotice(statusId, "画像をコピーできませんでした。「画像を保存」をお試しください。");
  } finally {
    button.disabled = false;
  }
}

copyImage.addEventListener("click", () => copyPhoto(copyImage, "copy-status"));
for (const button of [imageForX, shareImage]) {
  button.addEventListener("click", () => canCopyImage
    ? copyPhoto(button, "share-status")
    : savePhoto(button, "share-status"));
}
shareCopyText.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(shareMessage);
    setNotice("share-status", "テキストをコピーしました。");
  } catch {
    setNotice("share-status", "テキストをコピーできませんでした。");
  }
});

const xPostUrl = new URL("https://x.com/intent/tweet");
xPostUrl.searchParams.set("text", shareMessage);
shareOnX.href = xPostUrl.href;

const isMobileDevice = navigator.userAgentData?.mobile === true
  || /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)
  // iPadOS can use a desktop Mac user agent.
  || (/Macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const supportsSystemShare = typeof navigator.share === "function";
const textShareData = { text: shareMessage };
const supportsTextShare = supportsSystemShare && (navigator.canShare?.(textShareData) ?? true);
const supportsFileShare = supportsSystemShare && navigator.canShare?.({
  files: [new File([], "film.jpg", { type: "image/jpeg" })]
}) === true;
const useMobileShare = isMobileDevice && supportsFileShare;
desktopShare.hidden = useMobileShare;
shareCopyText.hidden = useMobileShare;
shareImage.hidden = useMobileShare;
updateImageActions();
systemShareText.hidden = !useMobileShare;
systemShare.disabled = !supportsFileShare;
systemShareText.disabled = !supportsTextShare;
if (useMobileShare) {
  systemShare.textContent = "共有";
  byId("share-actions").prepend(systemShare);
}

share.addEventListener("click", () => {
  setNotice("share-status", supportsFileShare ? "" : "このブラウザーでは端末の共有メニューを利用できません。");
  shareDialog.showModal();
});

systemShareText.addEventListener("click", async () => {
  systemShareText.disabled = true;
  setNotice("share-status", "");
  try {
    await navigator.share(textShareData);
  } catch (error) {
    if (error.name !== "AbortError") {
      setNotice("share-status", "テキストを共有できませんでした。");
    }
  } finally {
    systemShareText.disabled = false;
  }
});

systemShare.addEventListener("click", async () => {
  if (!image || systemShare.disabled) return;
  systemShare.disabled = true;
  setNotice("share-status", "画像を準備しています…");
  try {
    const name = photoExportName();
    const blob = await encodePhoto("image/jpeg", 0.93);
    const shareData = { text: shareMessage, files: [new File([blob], name, { type: blob.type })] };
    if (!navigator.canShare(shareData)) {
      setNotice("share-status", "画像と文章を一緒に共有できません。「画像を保存」で画像を保存できます。");
      return;
    }
    setNotice("share-status", "");
    await navigator.share(shareData);
  } catch (error) {
    if (error.name !== "AbortError") {
      setNotice("share-status", "共有メニューを開けませんでした。「画像を保存」で画像を保存できます。");
    }
  } finally {
    systemShare.disabled = false;
  }
});

async function savePhoto(button, statusId) {
  if (!image || button.disabled) return;
  button.disabled = true;
  setNotice(statusId, "画像を保存しています…");
  const name = photoExportName();
  try {
    const blob = await encodePhoto("image/jpeg", 0.93);
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    setNotice(statusId, "画像を保存しました。");
  } catch {
    setNotice(statusId, "画像を保存できませんでした。もう一度お試しください。");
  } finally {
    button.disabled = false;
  }
}

save.addEventListener("click", () => savePhoto(save, "save-status"));

refreshControls();
loadPhoto(samplePhoto, "サンプル写真", { sample: true });
