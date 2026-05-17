import Cookies from 'js-cookie';

type RealtimeStatus = 'connecting' | 'connected' | 'disconnected';

interface RealtimeOptions {
  path: string;
  onMessage: (payload: Record<string, unknown>) => void;
  onStatus?: (status: RealtimeStatus) => void;
}

function toWsBase(rawApiUrl: string | undefined): string {
  const devFallback = 'http://localhost:8000/api';
  const trimmed = (rawApiUrl || '').trim() || devFallback;
  const withoutTrailingSlash = trimmed.replace(/\/+$/, '');
  const withoutApi = withoutTrailingSlash.replace(/\/api(\/v\d+)?$/i, '');
  const parsed = new URL(withoutApi);
  const protocol = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${parsed.host}`;
}

export function openRealtimeSocket(options: RealtimeOptions): () => void {
  let socket: WebSocket | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let closed = false;
  let attempt = 0;

  const connect = () => {
    if (closed) {
      return;
    }
    const token = Cookies.get('access_token');
    if (!token) {
      options.onStatus?.('disconnected');
      retryTimer = setTimeout(connect, 1500);
      return;
    }

    const wsBase = toWsBase(process.env.NEXT_PUBLIC_API_URL);
    const wsUrl = `${wsBase}${options.path}`;

    options.onStatus?.('connecting');
    socket = new WebSocket(wsUrl);

    socket.onopen = () => {
      attempt = 0;
      options.onStatus?.('connected');
    };

    socket.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data) as Record<string, unknown>;
        options.onMessage(payload);
      } catch {
        // Ignore malformed realtime payloads.
      }
    };

    socket.onclose = () => {
      options.onStatus?.('disconnected');
      if (closed) {
        return;
      }
      attempt += 1;
      const delayMs = Math.min(1200 * 2 ** attempt, 8000);
      retryTimer = setTimeout(connect, delayMs);
    };

    socket.onerror = () => {
      socket?.close();
    };
  };

  connect();

  return () => {
    closed = true;
    if (retryTimer) {
      clearTimeout(retryTimer);
    }
    socket?.close();
  };
}
