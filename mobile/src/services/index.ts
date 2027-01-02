type Options = {
  headers?: HeadersInit;
  errors?: Partial<Record<number, string>>;
  acceptedStatuses?: readonly number[];
};

type FetchOptions = Options & {
  method?: string;
  body?: unknown;
};

export class HttpError extends Error {
  readonly status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.status = status;
  }
}

let requestNumber = 0;

function startRequestLog(method: string, url: string) {
  let endpoint = '(URL inválida)';
  try {
    const { origin, pathname } = new URL(url);
    const path = pathname
      .replace(/(\/addresses\/)[^/]+/g, '$1:id')
      .replace(/(\/ws\/)\d{8}(?=\/|$)/g, '$1:cep');
    endpoint = origin + path;
  } catch {
    // A falha de URL é tratada pelo cliente HTTP.
  }
  const label = `[HTTP #${++requestNumber}] ${method} ${endpoint}`;
  const start = Date.now();
  console.log(`${label} →`);

  return (status: number | undefined, failure?: string) => {
    const result = [status, failure]
      .filter((part) => part !== undefined)
      .join(' · ');
    console.log(`${label} ← ${result} (${Date.now() - start} ms)`);
  };
}

export async function fetch(
  url: string,
  {
    method = 'GET',
    body,
    headers,
    errors,
    acceptedStatuses,
  }: FetchOptions = {},
): Promise<unknown> {
  const requestHeaders = new Headers(headers);
  if (body !== undefined && !requestHeaders.has('Content-Type')) {
    requestHeaders.set('Content-Type', 'application/json');
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15_000);
  const finishLog = __DEV__ ? startRequestLog(method, url) : undefined;
  let status: number | undefined;
  let failure: string | undefined;
  try {
    const response = await globalThis.fetch(url, {
      method,
      headers: requestHeaders,
      body: JSON.stringify(body),
      redirect: 'error',
      signal: controller.signal,
    });
    status = response.status;
    if (
      !response.ok ||
      (acceptedStatuses && !acceptedStatuses.includes(response.status))
    ) {
      failure = 'resposta HTTP rejeitada';
      throw new HttpError(
        errors?.[response.status] ??
          (response.status === 503
            ? 'O acesso está indisponível no momento.'
            : 'Não foi possível concluir a solicitação. Tente novamente.'),
        response.status,
      );
    }

    const text = await response.text();
    if (!text) return undefined;
    try {
      return JSON.parse(text);
    } catch {
      failure = 'JSON inválido';
      throw new HttpError('O servidor retornou uma resposta inválida.');
    }
  } catch (error) {
    if (error instanceof HttpError) throw error;
    failure = controller.signal.aborted
      ? 'tempo esgotado'
      : 'falha na requisição';
    throw new HttpError(
      'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.',
    );
  } finally {
    clearTimeout(timeout);
    finishLog?.(status, failure);
  }
}

export function get(url: string, options?: Options) {
  return fetch(url, { ...options, method: 'GET' });
}

export function post(url: string, body?: unknown, options?: Options) {
  return fetch(url, { ...options, method: 'POST', body });
}

export function put(url: string, body?: unknown, options?: Options) {
  return fetch(url, { ...options, method: 'PUT', body });
}

function remove(url: string, options?: Options) {
  return fetch(url, { ...options, method: 'DELETE' });
}

export { remove as delete };
