import type {
  LeafCheckResult,
  PreparedLeafImage,
  SavedCorrection,
  TeachablePrediction,
} from '../types/leafwell';

interface TeachableModelInstance {
  predict: (image: HTMLImageElement | HTMLCanvasElement) => Promise<TeachablePrediction[]>;
  getTotalClasses?: () => number;
}

declare global {
  interface Window {
    tmImage?: {
      load: (modelURL: string, metadataURL: string) => Promise<TeachableModelInstance>;
    };
  }
}

const LOCAL_MODEL_URL = '/model/model.json?v=3';
const LOCAL_METADATA_URL = '/model/metadata.json?v=3';

const DB_NAME = 'leafwell-corrections';
const DB_VERSION = 1;
const STORE_NAME = 'corrections';

let cachedModelPromise: Promise<TeachableModelInstance> | null = null;

export async function preloadTeachableModel(): Promise<TeachableModelInstance> {
  if (!window.tmImage) {
    throw new Error('Teachable Machine library did not finish loading. Refresh the page and try again.');
  }
  if (!cachedModelPromise) {
    cachedModelPromise = window.tmImage.load(LOCAL_MODEL_URL, LOCAL_METADATA_URL).catch((err) => {
      cachedModelPromise = null;
      throw err;
    });
  }
  return cachedModelPromise;
}

export async function detectLeafWithTeachableMachine(
  imageDataUrl: string
): Promise<LeafCheckResult> {
  const model = await preloadTeachableModel();
  const img = await loadHtmlImage(imageDataUrl);
  const rawPredictions = await model.predict(img);

  const rawProbabilities: Record<string, number> = {};
  for (const item of rawPredictions) {
    rawProbabilities[item.className] = item.probability;
  }

  const corrections = await loadCorrections().catch(() => []);
  const adjustedPredictions = applyCorrections(rawPredictions, corrections);
  const sorted = [...adjustedPredictions].sort((a, b) => b.probability - a.probability);

  const topMatch = sorted[0] ?? { className: 'Healthy', probability: 0 };
  const otherMatches = sorted.slice(1);
  const guidance = getCareGuidanceForLabel(topMatch.className);

  const labels = rawPredictions.map((p) => p.className);

  return {
    topMatch,
    otherMatches,
    labels,
    rawProbabilities,
    careSteps: guidance.careSteps,
    suggestedQuestions: guidance.suggestedQuestions,
  };
}

export function applyCorrections(
  rawPredictions: TeachablePrediction[],
  corrections: SavedCorrection[]
): TeachablePrediction[] {
  if (corrections.length === 0) {
    return rawPredictions.map((p) => ({ ...p }));
  }

  const labels = rawPredictions.map((p) => p.className);
  const scores: Record<string, number> = {};
  for (const p of rawPredictions) {
    scores[p.className] = p.probability;
  }

  const threshold = 0.28;
  const sortedByNewest = [...corrections].sort((a, b) => b.timestamp - a.timestamp);

  let totalBoostWeight = 0;
  const boostVector: Record<string, number> = {};
  for (const label of labels) {
    boostVector[label] = 0;
  }

  sortedByNewest.forEach((correction, index) => {
    let sumSq = 0;
    for (const label of labels) {
      const a = scores[label] ?? 0;
      const b = correction.rawProbabilities[label] ?? 0;
      sumSq += (a - b) * (a - b);
    }
    const distance = Math.sqrt(sumSq);

    if (distance <= threshold && boostVector[correction.correctedLabel] !== undefined) {
      const similarity = Math.max(0, 1 - distance / threshold);
      const recency = Math.pow(0.98, index);
      const weight = similarity * similarity * recency;
      boostVector[correction.correctedLabel] += weight;
      totalBoostWeight += weight;
    }
  });

  if (totalBoostWeight <= 0) {
    return rawPredictions.map((p) => ({ ...p }));
  }

  const blendFactor = Math.min(0.65, totalBoostWeight * 0.45);
  const adjusted = rawPredictions.map((p) => {
    const correctionShare = boostVector[p.className] / totalBoostWeight;
    return {
      className: p.className,
      probability: (1 - blendFactor) * p.probability + blendFactor * correctionShare,
    };
  });

  const sum = adjusted.reduce((acc, item) => acc + item.probability, 0);
  if (sum <= 0) {
    return rawPredictions.map((p) => ({ ...p }));
  }

  return adjusted.map((item) => ({
    className: item.className,
    probability: item.probability / sum,
  }));
}

export function getCareGuidanceForLabel(label: string): {
  careSteps: string[];
  suggestedQuestions: string[];
} {
  switch (label) {
    case 'Fungal Spot':
      return {
        careSteps: [
          'Isolate the plant and trim badly spotted leaves with clean scissors.',
          'Water the soil directly and improve airflow around the leaves.',
          'Watch nearby leaves for spreading spots over the next few days.',
        ],
        suggestedQuestions: ['Watering tips?', 'Trim leaves?', 'Can it spread?'],
      };
    case 'Pest Damage':
      return {
        careSteps: [
          'Move the plant away from nearby houseplants while you inspect it.',
          'Check leaf undersides and stems gently for webbing, specks, or scale.',
          'Wipe leaves with a damp soft cloth or rinse gently with lukewarm water.',
        ],
        suggestedQuestions: ['Check leaf undersides?', 'Safe rinse steps?', 'Isolate how long?'],
      };
    case 'Withered':
      return {
        careSteps: [
          'Check soil moisture two inches down before adding any water.',
          'Ensure the pot has open drainage holes and no standing saucer water.',
          'Keep the plant out of harsh afternoon sun or cold drafts while it recovers.',
        ],
        suggestedQuestions: ['Overwatered or dry?', 'Check roots safely?', 'Light adjustment?'],
      };
    case 'Not Plant':
      return {
        careSteps: [
          'Frame a single plant leaf closely against a plain, soft-lit background.',
          'Hold the camera steady so leaf texture, edges, and spots stay sharp.',
          'Avoid glare or dark shadows across the leaf surface.',
        ],
        suggestedQuestions: ['Best photo lighting?', 'What leaves work best?'],
      };
    case 'Healthy':
    default:
      return {
        careSteps: [
          'Keep up your current watering and light routine if soil feels balanced.',
          'Wipe dust from leaves occasionally with a damp cloth for better light.',
          'Rotate the pot every couple of weeks for even growth.',
        ],
        suggestedQuestions: ['Watering schedule?', 'Fertilizer timing?', 'Repotting signs?'],
      };
  }
}

function openCorrectionsDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id', autoIncrement: true });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open local database'));
  });
}

export async function loadCorrections(): Promise<SavedCorrection[]> {
  const db = await openCorrectionsDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const req = store.getAll();
    req.onsuccess = () => resolve((req.result as SavedCorrection[]) ?? []);
    req.onerror = () => reject(req.error ?? new Error('Failed to read saved corrections'));
  });
}

export async function saveCorrection(
  correctedLabel: string,
  rawProbabilities: Record<string, number>,
  imageDataUrl: string
): Promise<SavedCorrection[]> {
  const thumbnailDataUrl = await createThumbnailDataUrl(imageDataUrl, 320);
  const db = await openCorrectionsDb();
  const entry: SavedCorrection = {
    timestamp: Date.now(),
    correctedLabel,
    rawProbabilities,
    thumbnailDataUrl,
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.add(entry);
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error ?? new Error('Failed to save correction'));
  });

  return loadCorrections();
}

export async function clearCorrections(): Promise<void> {
  const db = await openCorrectionsDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    const req = store.clear();
    req.onsuccess = () => resolve();
    req.onerror = () => reject(req.error ?? new Error('Failed to clear corrections'));
  });
}

export async function prepareLeafImageFromFile(file: File): Promise<PreparedLeafImage> {
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.readAsDataURL(file);
  });

  return normalizeImageDimensions(rawDataUrl, file.name);
}

export async function prepareLeafImageFromVideo(video: HTMLVideoElement): Promise<PreparedLeafImage> {
  const width = video.videoWidth || 1280;
  const height = video.videoHeight || 720;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not capture frame from camera.');
  }
  ctx.drawImage(video, 0, 0, width, height);

  const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
  return normalizeImageDimensions(dataUrl, 'camera-leaf.jpg');
}

async function createThumbnailDataUrl(dataUrl: string, maxDim: number): Promise<string> {
  const img = await loadHtmlImage(dataUrl);
  let width = img.naturalWidth || img.width;
  let height = img.naturalHeight || img.height;
  if (width > maxDim || height > maxDim) {
    const scale = maxDim / Math.max(width, height);
    width = Math.round(width * scale);
    height = Math.round(height * scale);
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.drawImage(img, 0, 0, width, height);
  return canvas.toDataURL('image/jpeg', 0.75);
}

async function normalizeImageDimensions(
  dataUrl: string,
  fileName: string
): Promise<PreparedLeafImage> {
  const img = await loadHtmlImage(dataUrl);
  const maxDim = 1024;
  let width = img.naturalWidth || img.width;
  let height = img.naturalHeight || img.height;

  if (width > maxDim || height > maxDim) {
    const scale = maxDim / Math.max(width, height);
    width = Math.round(width * scale);
    height = Math.round(height * scale);
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser canvas is unavailable.');
  }
  ctx.drawImage(img, 0, 0, width, height);

  const normalizedDataUrl = canvas.toDataURL('image/jpeg', 0.92);
  return {
    dataUrl: normalizedDataUrl,
    fileName,
    width,
    height,
  };
}

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode the selected image.'));
    img.src = src;
  });
}
