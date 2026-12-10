import { AI_PROVIDERS, loadAIConfig, type AIConfig } from './aiConfig';

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface GeneratedFlashcard {
  front: string;
  back: string;
}

export interface TriageSuggestion {
  topicId: string;
  reason: string;
  cleanTitle?: string;
}

function stripHtml(html: string): string {
  if (!html) return '';
  return html
    .replace(/<\/(p|div|h1|h2|h3|li|blockquote|pre)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function extractJsonBlock(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1]) return fenced[1].trim();
  const firstArr = trimmed.indexOf('[');
  const lastArr = trimmed.lastIndexOf(']');
  if (firstArr !== -1 && lastArr > firstArr) {
    return trimmed.slice(firstArr, lastArr + 1);
  }
  const firstObj = trimmed.indexOf('{');
  const lastObj = trimmed.lastIndexOf('}');
  if (firstObj !== -1 && lastObj > firstObj) {
    return trimmed.slice(firstObj, lastObj + 1);
  }
  return trimmed;
}

function extractHtmlBlock(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:html)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1]) return fenced[1].trim();
  return trimmed;
}

function mapProviderError(status: number, fallbackMsg: string): Error {
  if (status === 401 || status === 403) {
    return new Error('Chave de IA inválida ou sem permissão. Verifique em Configurações.');
  }
  if (status === 429) {
    return new Error('Limite de requisições atingido no provedor de IA. Tente novamente em instantes.');
  }
  if (status === 404) {
    return new Error('Modelo não encontrado no provedor selecionado. Tente trocar o modelo nas Configurações.');
  }
  return new Error(fallbackMsg || `Erro ao consultar IA (${status})`);
}

/**
 * Unified multi-provider LLM completion client supporting Gemini, Claude, OpenAI (ChatGPT),
 * DeepSeek, and OpenAI-compatible custom endpoints directly from browser or Capacitor WebView.
 */
export async function completeWithAI(
  opts: {
    system: string;
    messages: ChatTurn[];
    temperature?: number;
    maxTokens?: number;
  },
  overrideConfig?: AIConfig
): Promise<string> {
  const cfg = overrideConfig ?? loadAIConfig();
  if (!cfg.apiKey.trim()) {
    throw new Error('Configure sua chave de IA em Configurações para usar este recurso.');
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('Sem conexão com a internet para consultar a IA.');
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 35_000);
  const temperature = opts.temperature ?? 0.45;
  const maxTokens = opts.maxTokens ?? 1600;

  try {
    if (cfg.provider === 'gemini') {
      const model = cfg.model || 'gemini-2.5-flash';
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent?key=${encodeURIComponent(cfg.apiKey)}`;
      const res = await fetch(url, {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: opts.system }] },
          contents: opts.messages.map((m) => ({
            role: m.role === 'assistant' ? 'model' : 'user',
            parts: [{ text: m.content }],
          })),
          generationConfig: {
            temperature,
            maxOutputTokens: maxTokens,
          },
        }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
        throw mapProviderError(res.status, err.error?.message || res.statusText);
      }
      const json = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('')?.trim();
      if (!text) throw new Error('A IA retornou uma resposta vazia.');
      return text;
    }

    if (cfg.provider === 'claude') {
      const model = cfg.model || 'claude-sonnet-4-5';
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': cfg.apiKey,
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true',
        },
        body: JSON.stringify({
          model,
          max_tokens: maxTokens,
          temperature,
          system: opts.system,
          messages: opts.messages.map((m) => ({ role: m.role, content: m.content })),
        }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
        throw mapProviderError(res.status, err.error?.message || res.statusText);
      }
      const json = (await res.json()) as {
        content?: Array<{ type?: string; text?: string }>;
      };
      const text = json.content
        ?.filter((c) => c.type === 'text')
        .map((c) => c.text ?? '')
        .join('')
        .trim();
      if (!text) throw new Error('A IA retornou uma resposta vazia.');
      return text;
    }

    // OpenAI / DeepSeek / Custom OpenAI-compatible endpoint
    let endpoint = 'https://api.openai.com/v1/chat/completions';
    if (cfg.provider === 'deepseek') {
      endpoint = 'https://api.deepseek.com/chat/completions';
    } else if (cfg.provider === 'custom') {
      const base = (cfg.customBaseUrl || '').trim().replace(/\/+$/, '');
      if (!base) {
        throw new Error('Informe a URL base do provedor customizado em Configurações.');
      }
      endpoint = base.endsWith('/chat/completions') ? base : `${base}/chat/completions`;
    }

    const res = await fetch(endpoint, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.apiKey}`,
      },
      body: JSON.stringify({
        model: cfg.model || AI_PROVIDERS.find((p) => p.id === cfg.provider)?.defaultModel || 'gpt-4o-mini',
        temperature,
        max_tokens: maxTokens,
        messages: [
          { role: 'system', content: opts.system },
          ...opts.messages.map((m) => ({ role: m.role, content: m.content })),
        ],
      }),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
      throw mapProviderError(res.status, err.error?.message || res.statusText);
    }
    const json = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const text = json.choices?.[0]?.message?.content?.trim();
    if (!text) throw new Error('A IA retornou uma resposta vazia.');
    return text;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('Tempo esgotado ao aguardar resposta da IA.');
    }
    throw err instanceof Error ? err : new Error('Não foi possível conectar ao provedor de IA.');
  } finally {
    clearTimeout(timeout);
  }
}

export async function testAIConnection(config?: AIConfig): Promise<string> {
  const reply = await completeWithAI(
    {
      system: 'Responda apenas com "OK" em uma palavra.',
      messages: [{ role: 'user', content: 'Teste de conexão.' }],
      temperature: 0,
      maxTokens: 16,
    },
    config
  );
  return reply;
}

export async function generateFlashcardsFromTopic(params: {
  subjectName: string;
  topicTitle: string;
  noteHtml: string;
  count?: number;
}): Promise<GeneratedFlashcard[]> {
  const noteText = stripHtml(params.noteHtml).slice(0, 7500);
  const count = params.count ?? 5;

  const prompt = noteText.length > 40
    ? `Matéria: ${params.subjectName}\nTópico: ${params.topicTitle}\n\nAnotações do estudante:\n${noteText}\n\nCrie exatamente ${count} flashcards de revisão espaçada em português (Brasil), focando nos conceitos mais importantes e práticos. Perguntas diretas e respostas claras (1 a 3 frases).`
    : `Matéria: ${params.subjectName}\nTópico: ${params.topicTitle}\n\nAinda não há anotações detalhadas. Crie exatamente ${count} flashcards essenciais em português (Brasil) cobrindo os fundamentos indispensáveis deste tópico.`;

  const raw = await completeWithAI({
    system:
      'Você é um especialista em aprendizagem ativa e revisão espaçada. Retorne APENAS um array JSON válido no formato [{"front":"pergunta","back":"resposta"}], sem markdown extra nem texto fora do JSON.',
    messages: [{ role: 'user', content: prompt }],
    temperature: 0.4,
    maxTokens: 1400,
  });

  const parsed = JSON.parse(extractJsonBlock(raw)) as unknown;
  if (!Array.isArray(parsed)) {
    throw new Error('Não foi possível interpretar os flashcards gerados.');
  }
  const cards = parsed
    .filter(
      (item): item is GeneratedFlashcard =>
        Boolean(item) &&
        typeof (item as GeneratedFlashcard).front === 'string' &&
        typeof (item as GeneratedFlashcard).back === 'string'
    )
    .map((c) => ({ front: c.front.trim(), back: c.back.trim() }))
    .filter((c) => c.front.length > 0 && c.back.length > 0);

  if (!cards.length) {
    throw new Error('Nenhum flashcard válido foi retornado.');
  }
  return cards;
}

export async function organizeNoteWithAI(params: {
  subjectName: string;
  topicTitle: string;
  noteHtml: string;
}): Promise<string> {
  const noteText = stripHtml(params.noteHtml).slice(0, 8500);
  const hasRichNotes = noteText.length > 80;

  const userPrompt = hasRichNotes
    ? `Matéria: ${params.subjectName}\nTópico: ${params.topicTitle}\n\nReorganize e refine as anotações abaixo preservando todo o conteúdo do estudante, deixando-as claras, estruturadas e fáceis de revisar:\n\n${noteText}`
    : `Matéria: ${params.subjectName}\nTópico: ${params.topicTitle}\n\nCrie um guia enxuto e editorial de estudos sobre este tópico contendo: visão geral, conceitos-chave, um exemplo prático e um pequeno checklist de domínio.`;

  const raw = await completeWithAI({
    system:
      'Você escreve notas de estudo editoriais e claras em português (Brasil). Retorne APENAS HTML semântico limpo compatível com Tiptap usando somente tags <h2>, <p>, <strong>, <ul>, <ol>, <li>, <blockquote>, <pre><code>. Não inclua <html>, <body>, <style> nem texto fora do HTML.',
    messages: [{ role: 'user', content: userPrompt }],
    temperature: 0.35,
    maxTokens: 1800,
  });

  return extractHtmlBlock(raw);
}

export async function askFeynmanTutor(params: {
  subjectName: string;
  topicTitle: string;
  noteHtml: string;
  history: ChatTurn[];
  userMessage: string;
}): Promise<string> {
  const noteText = stripHtml(params.noteHtml).slice(0, 5000);
  const system = [
    'Você é um tutor de estudos no método Feynman dentro do app Axis. Fale em português (Brasil), de forma clara, calma, objetiva e sem bajulação.',
    `Contexto atual -> Matéria: ${params.subjectName} | Tópico: ${params.topicTitle}.`,
    noteText ? `Anotações atuais do estudante:\n${noteText}` : 'O estudante ainda não escreveu notas detalhadas.',
    'Quando o estudante responder algo, avalie brevemente o que acertou, corrija eventuais lacunas com clareza e proponha o próximo passo curto.',
  ].join('\n\n');

  const messages: ChatTurn[] = [
    ...params.history.slice(-8),
    { role: 'user', content: params.userMessage },
  ];

  return completeWithAI({
    system,
    messages,
    temperature: 0.5,
    maxTokens: 1100,
  });
}

export async function suggestInboxTriage(params: {
  itemTitle: string;
  itemUrl?: string;
  topics: Array<{ id: string; title: string; subjectName: string }>;
}): Promise<TriageSuggestion> {
  if (!params.topics.length) {
    throw new Error('Crie ao menos um tópico antes de usar a triagem inteligente.');
  }

  const catalog = params.topics
    .map((t) => `- id: "${t.id}" | matéria: "${t.subjectName}" | tópico: "${t.title}"`)
    .join('\n');

  const raw = await completeWithAI({
    system:
      'Você classifica itens de estudo na Inbox para o tópico mais adequado. Retorne APENAS JSON válido no formato {"topicId":"...","reason":"justificativa curta em 1 frase"}. Use exatamente um dos topicId listados.',
    messages: [
      {
        role: 'user',
        content: `Item capturado: "${params.itemTitle}"${params.itemUrl ? `\nURL: ${params.itemUrl}` : ''}\n\nTópicos disponíveis:\n${catalog}`,
      },
    ],
    temperature: 0.15,
    maxTokens: 250,
  });

  const parsed = JSON.parse(extractJsonBlock(raw)) as Partial<TriageSuggestion>;
  const valid = params.topics.find((t) => t.id === parsed.topicId);
  if (!valid) {
    throw new Error('A IA não encontrou um tópico correspondente.');
  }
  return {
    topicId: valid.id,
    reason: parsed.reason?.trim() || `Melhor encaixe em ${valid.subjectName} · ${valid.title}`,
  };
}
