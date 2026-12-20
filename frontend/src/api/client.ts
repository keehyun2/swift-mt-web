import type {
  ApiErrorBody,
  GenerateResponse,
  MessageSpec,
  MxParseRequest,
  MxParseResponse,
  ParseResponse,
  SampleResponse,
  SwiftMessagePayload,
  ToMxResponse,
  ValidateResponse,
} from '../types/swift';

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/$/, '');

export class ApiRequestError extends Error {
  status: number;
  errorType: string;
  fieldPath?: string;

  constructor(status: number, body: ApiErrorBody) {
    super(body.message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.errorType = body.error;
    this.fieldPath = body.field_path;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  if (!res.ok) {
    let body: ApiErrorBody = {
      error: 'http_error',
      message: `HTTP ${res.status} ${res.statusText}`,
    };
    try {
      body = (await res.json()) as ApiErrorBody;
    } catch {
      // keep fallback body
    }
    throw new ApiRequestError(res.status, body);
  }

  return (await res.json()) as T;
}

export const swiftApi = {
  listMessages: async (signal?: AbortSignal): Promise<MessageSpec[]> => {
    const res = await request<{ messages: MessageSpec[] }>('/api/v1/messages', { signal });
    return res.messages;
  },

  getSample: (mt: string, scenario?: string, signal?: AbortSignal): Promise<SampleResponse> => {
    const qs = scenario ? `?scenario=${encodeURIComponent(scenario)}` : '';
    return request<SampleResponse>(`/api/v1/messages/${encodeURIComponent(mt)}/sample${qs}`, {
      signal,
    });
  },

  generate: (
    mt: string,
    payload: SwiftMessagePayload,
    signal?: AbortSignal,
  ): Promise<GenerateResponse> => {
    return request<GenerateResponse>(`/api/v1/messages/${encodeURIComponent(mt)}/generate`, {
      method: 'POST',
      body: JSON.stringify(payload),
      signal,
    });
  },

  validate: (
    mt: string,
    payload: SwiftMessagePayload,
    signal?: AbortSignal,
  ): Promise<ValidateResponse> => {
    return request<ValidateResponse>(`/api/v1/messages/${encodeURIComponent(mt)}/validate`, {
      method: 'POST',
      body: JSON.stringify(payload),
      signal,
    });
  },

  parse: (raw: string, signal?: AbortSignal): Promise<ParseResponse> => {
    return request<ParseResponse>('/api/v1/messages/parse', {
      method: 'POST',
      body: JSON.stringify({ raw }),
      signal,
    });
  },

  toMx: (
    mt: string,
    payload: SwiftMessagePayload,
    signal?: AbortSignal,
  ): Promise<ToMxResponse> => {
    return request<ToMxResponse>(`/api/v1/messages/${encodeURIComponent(mt)}/to-mx`, {
      method: 'POST',
      body: JSON.stringify(payload),
      signal,
    });
  },

  parseMx: (xml: string, targetMt?: string, signal?: AbortSignal): Promise<MxParseResponse> => {
    const body: MxParseRequest = { xml };
    if (targetMt) body.target_mt = targetMt;
    return request<MxParseResponse>('/api/v1/mx/parse', {
      method: 'POST',
      body: JSON.stringify(body),
      signal,
    });
  },
};
