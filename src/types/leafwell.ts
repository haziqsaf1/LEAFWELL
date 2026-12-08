export type LeafClassLabel =
  | 'Healthy'
  | 'Fungal Spot'
  | 'Pest Damage'
  | 'Not Plant'
  | 'Withered';

export interface TeachablePrediction {
  className: string;
  probability: number;
}

export interface PreparedLeafImage {
  dataUrl: string;
  fileName: string;
  width: number;
  height: number;
}

export interface SavedCorrection {
  id?: number;
  timestamp: number;
  correctedLabel: string;
  rawProbabilities: Record<string, number>;
  thumbnailDataUrl: string;
}

export interface LeafCheckResult {
  topMatch: TeachablePrediction;
  otherMatches: TeachablePrediction[];
  labels: string[];
  rawProbabilities: Record<string, number>;
  careSteps: string[];
  suggestedQuestions: string[];
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  error?: boolean;
}
