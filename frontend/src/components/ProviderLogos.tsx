import type { AIProviderId } from '../lib/aiConfig';

export function ProviderLogo({ provider, className = 'w-5 h-5' }: { provider: AIProviderId; className?: string }) {
  switch (provider) {
    case 'gemini':
      // Google Gemini four-point sparkle
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="gemini-grad" x1="2" y1="2" x2="22" y2="22" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#4E8DF5" />
              <stop offset="55%" stopColor="#9B72CB" />
              <stop offset="100%" stopColor="#D96570" />
            </linearGradient>
          </defs>
          <path
            d="M12 2C12.35 7.45 16.55 11.65 22 12C16.55 12.35 12.35 16.55 12 22C11.65 16.55 7.45 12.35 2 12C7.45 11.65 11.65 7.45 12 2Z"
            fill="url(#gemini-grad)"
          />
        </svg>
      );

    case 'claude':
      // Anthropic Claude sunburst mark
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <g stroke="#D97757" strokeWidth="2.1" strokeLinecap="round">
            <line x1="12" y1="2.5" x2="12" y2="21.5" />
            <line x1="2.5" y1="12" x2="21.5" y2="12" />
            <line x1="5.2" y1="5.2" x2="18.8" y2="18.8" />
            <line x1="18.8" y1="5.2" x2="5.2" y2="18.8" />
            <line x1="7.8" y1="3.4" x2="16.2" y2="20.6" strokeWidth="1.5" />
            <line x1="20.6" y1="7.8" x2="3.4" y2="16.2" strokeWidth="1.5" />
          </g>
          <circle cx="12" cy="12" r="2.2" fill="#D97757" />
        </svg>
      );

    case 'openai':
      // OpenAI / ChatGPT hexagonal blossom
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <path
            d="M21.05 9.95a5.28 5.28 0 0 0-.45-4.35 5.36 5.36 0 0 0-5.77-2.57A5.28 5.28 0 0 0 10.85 1.2a5.36 5.36 0 0 0-5.11 3.71 5.28 5.28 0 0 0-3.53 2.56 5.36 5.36 0 0 0 .66 6.28 5.28 5.28 0 0 0 .45 4.35 5.36 5.36 0 0 0 5.77 2.57 5.28 5.28 0 0 0 3.98 1.78 5.36 5.36 0 0 0 5.12-3.71 5.28 5.28 0 0 0 3.53-2.56 5.36 5.36 0 0 0-.67-6.23Z"
            stroke="#10A37F"
            strokeWidth="1.55"
            strokeLinejoin="round"
          />
          <path
            d="M12 7.2 16.15 9.6v4.8L12 16.8l-4.15-2.4V9.6L12 7.2Z"
            stroke="#10A37F"
            strokeWidth="1.45"
            strokeLinejoin="round"
          />
          <path
            d="M12 7.2V2.6M16.15 9.6l4-2.3M16.15 14.4l4 2.3M12 16.8v4.6M7.85 14.4l-4 2.3M7.85 9.6l-4-2.3"
            stroke="#10A37F"
            strokeWidth="1.35"
            strokeLinecap="round"
          />
        </svg>
      );

    case 'deepseek':
      // DeepSeek stylized blue whale emblem
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" aria-hidden="true">
          <defs>
            <linearGradient id="deepseek-grad" x1="3" y1="5" x2="21" y2="19" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#4D6BFE" />
              <stop offset="100%" stopColor="#7C9BFF" />
            </linearGradient>
          </defs>
          <path
            d="M4.2 14.2c1.1 3.2 4.3 5.1 8.1 5.1 4.4 0 7.9-2.8 8.7-6.8.2-1-.6-1.7-1.4-1.3-1.4.7-2.7.8-3.8.2-.7-.4-.9-1.2-.5-1.9.6-1 1.4-2.1 1.1-3.3-.2-.8-1.1-1.1-1.8-.6-1.5 1-2.7 2.4-4 3.1-1.9 1-4.1.6-5.5 1.8-1.1.9-1.3 2.4-.9 3.7Z"
            fill="url(#deepseek-grad)"
          />
          <circle cx="9.6" cy="14.1" r="1.05" fill="#0a0a0a" />
          <path d="M5.4 16.5c2.2 1.2 5.3 1.4 8.2.3" stroke="rgba(255,255,255,0.45)" strokeWidth="1.2" strokeLinecap="round" />
        </svg>
      );

    default:
      // Custom OpenAI-compatible provider mark
      return (
        <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3z" />
          <path d="M12 12l8-4.5M12 12v9M12 12L4 7.5" />
        </svg>
      );
  }
}
