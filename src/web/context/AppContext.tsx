import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { Role } from '../../shared/types';
import { initApiRole, setApiRole } from '../lib/api';

interface Bootstrap {
  version: string;
  dataDir: string;
  models?: string[];
}

export interface ToastMessage {
  id: number;
  tone: 'success' | 'error' | 'info';
  message: string;
}

interface AppContextValue {
  role: Role;
  setRole: (role: Role) => void;
  bootstrap: Bootstrap | null;
  notify: (message: string, tone?: ToastMessage['tone']) => void;
  toasts: ToastMessage[];
  dismissToast: (id: number) => void;
  newProjectOpen: boolean;
  openNewProject: () => void;
  closeNewProject: () => void;
  refreshTick: number;
  refresh: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

let toastSeq = 1;

export function AppProvider({ children }: { children: ReactNode }) {
  const [role, setRoleState] = useState<Role>(() => initApiRole());
  const [bootstrap, setBootstrap] = useState<Bootstrap | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [newProjectOpen, setNewProjectOpen] = useState(false);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    fetch('/api/bootstrap')
      .then((response) => response.json())
      .then((data) => setBootstrap(data))
      .catch(() => setBootstrap(null));
  }, []);

  const setRole = useCallback((next: Role) => {
    setApiRole(next);
    setRoleState(next);
    setRefreshTick((tick) => tick + 1);
  }, []);

  const notify = useCallback((message: string, tone: ToastMessage['tone'] = 'info') => {
    const id = toastSeq++;
    setToasts((current) => [...current, { id, tone, message }]);
    setTimeout(() => {
      setToasts((current) => current.filter((toast) => toast.id !== id));
    }, 4800);
  }, []);

  const dismissToast = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const refresh = useCallback(() => setRefreshTick((tick) => tick + 1), []);

  const value = useMemo(
    () => ({
      role,
      setRole,
      bootstrap,
      notify,
      toasts,
      dismissToast,
      newProjectOpen,
      openNewProject: () => setNewProjectOpen(true),
      closeNewProject: () => setNewProjectOpen(false),
      refreshTick,
      refresh,
    }),
    [role, setRole, bootstrap, notify, toasts, dismissToast, newProjectOpen, refreshTick, refresh],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const value = useContext(AppContext);
  if (!value) throw new Error('useApp must be used inside AppProvider');
  return value;
}
