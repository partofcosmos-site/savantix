// Chrome Built-in AI (On-Device Gemini Nano) Service — Tier 0 Zero-Cost Inference
// Strictly web-page compliant:
// - Uses self.LanguageModel.availability() + self.LanguageModel.create() and self.Summarizer
// - NEVER passes topK / temperature or calls params() (restricted on web pages)
// - Checks navigator.userActivation.isActive before triggering a 'downloadable' model download

export type BuiltInAIAvailability = 'available' | 'downloadable' | 'downloading' | 'unavailable';

export interface BuiltInAIStatus {
  supported: boolean;
  languageModel: BuiltInAIAvailability;
  summarizer: BuiltInAIAvailability;
}

interface LanguageModelSessionLike {
  prompt: (input: string, options?: { signal?: AbortSignal }) => Promise<string>;
  destroy?: () => void;
}

interface LanguageModelStaticLike {
  availability: (options?: Record<string, unknown>) => Promise<BuiltInAIAvailability>;
  create: (options?: {
    initialPrompts?: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
    signal?: AbortSignal;
    monitor?: (m: EventTarget) => void;
  }) => Promise<LanguageModelSessionLike>;
}

interface SummarizerSessionLike {
  summarize: (text: string, options?: { context?: string; signal?: AbortSignal }) => Promise<string>;
  destroy?: () => void;
}

interface SummarizerStaticLike {
  availability: (options?: Record<string, unknown>) => Promise<BuiltInAIAvailability>;
  create: (options?: {
    type?: 'key-points' | 'tldr' | 'teaser' | 'headline';
    format?: 'markdown' | 'plain-text';
    length?: 'short' | 'medium' | 'long';
    sharedContext?: string;
    signal?: AbortSignal;
  }) => Promise<SummarizerSessionLike>;
}

function getGlobalScope(): Record<string, any> {
  if (typeof self !== 'undefined') return self as any;
  return globalThis as any;
}

function getLanguageModelApi(): LanguageModelStaticLike | null {
  const scope = getGlobalScope();
  const api = scope?.LanguageModel;
  if (api && typeof api.availability === 'function' && typeof api.create === 'function') {
    return api as LanguageModelStaticLike;
  }
  return null;
}

function getSummarizerApi(): SummarizerStaticLike | null {
  const scope = getGlobalScope();
  const api = scope?.Summarizer;
  if (api && typeof api.availability === 'function' && typeof api.create === 'function') {
    return api as SummarizerStaticLike;
  }
  return null;
}

function isUserActivationActive(): boolean {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as any;
  return Boolean(nav?.userActivation?.isActive);
}

export class ChromeBuiltInAIService {
  public static async getLanguageModelAvailability(): Promise<BuiltInAIAvailability> {
    const api = getLanguageModelApi();
    if (!api) return 'unavailable';
    try {
      const status = await api.availability();
      if (status === 'available' || status === 'downloadable' || status === 'downloading' || status === 'unavailable') {
        return status;
      }
      return 'unavailable';
    } catch {
      return 'unavailable';
    }
  }

  public static async getSummarizerAvailability(): Promise<BuiltInAIAvailability> {
    const api = getSummarizerApi();
    if (!api) return 'unavailable';
    try {
      const status = await api.availability();
      if (status === 'available' || status === 'downloadable' || status === 'downloading' || status === 'unavailable') {
        return status;
      }
      return 'unavailable';
    } catch {
      return 'unavailable';
    }
  }

  public static async getStatus(): Promise<BuiltInAIStatus> {
    const [languageModel, summarizer] = await Promise.all([
      this.getLanguageModelAvailability(),
      this.getSummarizerAvailability(),
    ]);
    return {
      supported: languageModel !== 'unavailable' || summarizer !== 'unavailable',
      languageModel,
      summarizer,
    };
  }

  /**
   * Returns true only when Gemini Nano is immediately ready on-device without needing a download gesture.
   */
  public static async isAvailableNow(): Promise<boolean> {
    return (await this.getLanguageModelAvailability()) === 'available';
  }

  /**
   * Prompts the on-device Chrome LanguageModel without passing restricted sampling parameters
   * (no topK, no temperature, no params() calls).
   */
  public static async prompt(
    userPrompt: string,
    systemPrompt?: string,
    options?: { signal?: AbortSignal; allowDownloadOnGesture?: boolean }
  ): Promise<string> {
    const api = getLanguageModelApi();
    if (!api) {
      throw new Error('Chrome Built-in AI (LanguageModel) is not available in this browser.');
    }

    const availability = await this.getLanguageModelAvailability();
    if (availability === 'unavailable') {
      throw new Error('On-device LanguageModel is unavailable on this device.');
    }
    if (availability === 'downloadable') {
      if (!options?.allowDownloadOnGesture || !isUserActivationActive()) {
        throw new Error('On-device Gemini Nano download requires an active user click gesture.');
      }
    }

    const createOpts: {
      initialPrompts?: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
      signal?: AbortSignal;
    } = {};

    if (systemPrompt && systemPrompt.trim()) {
      createOpts.initialPrompts = [{ role: 'system', content: systemPrompt.trim() }];
    }
    if (options?.signal) {
      createOpts.signal = options.signal;
    }

    const session = await api.create(createOpts);
    try {
      const response = await session.prompt(userPrompt, options?.signal ? { signal: options.signal } : undefined);
      return String(response || '').trim();
    } finally {
      try {
        session.destroy?.();
      } catch {
        // ignore cleanup errors
      }
    }
  }

  /**
   * Summarizes study notes or transcripts on-device via Chrome's built-in Summarizer API.
   */
  public static async summarize(
    text: string,
    options?: {
      type?: 'key-points' | 'tldr' | 'teaser' | 'headline';
      format?: 'markdown' | 'plain-text';
      length?: 'short' | 'medium' | 'long';
      sharedContext?: string;
      context?: string;
      signal?: AbortSignal;
      allowDownloadOnGesture?: boolean;
    }
  ): Promise<string> {
    const api = getSummarizerApi();
    if (!api) {
      throw new Error('Chrome Built-in Summarizer API is not available in this browser.');
    }

    const availability = await this.getSummarizerAvailability();
    if (availability === 'unavailable') {
      throw new Error('On-device Summarizer is unavailable on this device.');
    }
    if (availability === 'downloadable') {
      if (!options?.allowDownloadOnGesture || !isUserActivationActive()) {
        throw new Error('On-device Summarizer download requires an active user click gesture.');
      }
    }

    const session = await api.create({
      type: options?.type || 'key-points',
      format: options?.format || 'markdown',
      length: options?.length || 'medium',
      sharedContext: options?.sharedContext,
      signal: options?.signal,
    });

    try {
      const result = await session.summarize(text, {
        context: options?.context,
        signal: options?.signal,
      });
      return String(result || '').trim();
    } finally {
      try {
        session.destroy?.();
      } catch {
        // ignore cleanup errors
      }
    }
  }
}
