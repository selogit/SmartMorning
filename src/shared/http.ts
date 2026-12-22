export interface RequestOptions extends Omit<RequestInit, 'signal'> {
  timeoutMs: number;
  onTimeout: () => Error;
  fetchImpl?: typeof fetch;
}

export async function request<T>(
  url: string,
  { timeoutMs, onTimeout, fetchImpl = fetch, ...init }: RequestOptions,
  read: (res: Response) => Promise<T>
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await read(await fetchImpl(url, { ...init, signal: controller.signal }));
  } catch (e: any) {
    if (e?.name === 'AbortError') throw onTimeout();
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

export const rethrowAbort = (e: any): null => {
  if (e?.name === 'AbortError') throw e;
  return null;
};
