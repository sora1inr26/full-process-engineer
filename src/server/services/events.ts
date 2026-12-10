export interface RealtimeEvent {
  type: string;
  projectId?: string;
  at: string;
  data: Record<string, unknown>;
}

type Listener = (event: RealtimeEvent) => void;

const listeners = new Set<Listener>();

export function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function publish(type: string, data: Record<string, unknown>, projectId?: string): void {
  const event: RealtimeEvent = {
    type,
    projectId,
    at: new Date().toISOString(),
    data,
  };
  for (const listener of listeners) {
    try {
      listener(event);
    } catch {
      // A broken SSE connection must not break the workflow.
    }
  }
}
