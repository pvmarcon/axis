export type AIProviderId = 'gemini' | 'claude' | 'openai' | 'deepseek' | 'custom';

export interface AIProviderMeta {
  id: AIProviderId;
  name: string;
  company: string;
  tagline: string;
  defaultModel: string;
  models: string[];
  keyPlaceholder: string;
  accent: string;
}

export interface AIConfig {
  provider: AIProviderId;
  apiKey: string;
  model: string;
  customBaseUrl?: string;
  enabled: boolean;
}

export const AI_PROVIDERS: AIProviderMeta[] = [
  {
    id: 'gemini',
    name: 'Gemini',
    company: 'Google',
    tagline: 'Rápido, multimodal e ótimo com PDFs longos',
    defaultModel: 'gemini-2.5-flash',
    models: ['gemini-2.5-flash', 'gemini-2.5-pro', 'gemini-2.0-flash'],
    keyPlaceholder: 'AIzaSy...',
    accent: '#8ab4f8',
  },
  {
    id: 'claude',
    name: 'Claude',
    company: 'Anthropic',
    tagline: 'Excelente para explicações claras e resumos editoriais',
    defaultModel: 'claude-sonnet-4-5',
    models: ['claude-sonnet-4-5', 'claude-haiku-4-5', 'claude-opus-4-1'],
    keyPlaceholder: 'sk-ant-...',
    accent: '#d97757',
  },
  {
    id: 'openai',
    name: 'ChatGPT',
    company: 'OpenAI',
    tagline: 'Versátil para flashcards, simulados e revisão ativa',
    defaultModel: 'gpt-4o-mini',
    models: ['gpt-4o-mini', 'gpt-4.1', 'o4-mini'],
    keyPlaceholder: 'sk-proj-...',
    accent: '#74aa9c',
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    company: 'DeepSeek',
    tagline: 'Alto raciocínio com custo reduzido em exatas e código',
    defaultModel: 'deepseek-chat',
    models: ['deepseek-chat', 'deepseek-reasoner'],
    keyPlaceholder: 'sk-...',
    accent: '#6c8cff',
  },
  {
    id: 'custom',
    name: 'Outro provedor',
    company: 'Compatível OpenAI',
    tagline: 'OpenRouter, Groq, Ollama local ou endpoint próprio',
    defaultModel: 'llama-3.3-70b-versatile',
    models: ['llama-3.3-70b-versatile', 'qwen-2.5-72b', 'mistral-large'],
    keyPlaceholder: 'sk-...',
    accent: '#a48ce0',
  },
];

const AI_CONFIG_KEY = 'axis_ai_config_v1';

export function loadAIConfig(): AIConfig {
  try {
    const raw = localStorage.getItem(AI_CONFIG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AIConfig>;
      const provider = AI_PROVIDERS.some((p) => p.id === parsed.provider)
        ? (parsed.provider as AIProviderId)
        : 'gemini';
      const meta = AI_PROVIDERS.find((p) => p.id === provider)!;
      return {
        provider,
        apiKey: parsed.apiKey ?? '',
        model: parsed.model || meta.defaultModel,
        customBaseUrl: parsed.customBaseUrl ?? '',
        enabled: Boolean(parsed.apiKey?.trim()),
      };
    }
  } catch {
    // ignore
  }
  return {
    provider: 'gemini',
    apiKey: '',
    model: 'gemini-2.5-flash',
    customBaseUrl: '',
    enabled: false,
  };
}

export function saveAIConfig(config: AIConfig): AIConfig {
  const clean: AIConfig = {
    provider: config.provider,
    apiKey: config.apiKey.trim(),
    model: config.model.trim() || AI_PROVIDERS.find((p) => p.id === config.provider)!.defaultModel,
    customBaseUrl: config.customBaseUrl?.trim() || '',
    enabled: Boolean(config.apiKey.trim()),
  };
  try {
    localStorage.setItem(AI_CONFIG_KEY, JSON.stringify(clean));
  } catch {
    // ignore
  }
  return clean;
}

export function clearAIConfig(): AIConfig {
  try {
    localStorage.removeItem(AI_CONFIG_KEY);
  } catch {
    // ignore
  }
  return loadAIConfig();
}
