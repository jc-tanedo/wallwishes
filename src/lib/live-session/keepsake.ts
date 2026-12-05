import type { PledgePublic, SessionPublic, ThemeMode } from '../types';
import { liveSession, responseData, screenState, sessionAppearance, type ScreenPorts } from './runtime';

export function createKeepsakeController(id: string, pledgeId: string, ports: ScreenPorts) {
  const appearance = sessionAppearance(id, ports.storage);
  const state = screenState({
    session: null as SessionPublic | null,
    pledge: null as PledgePublic | null,
    theme: 'light' as ThemeMode,
    loading: true,
    errorMsg: '',
  }, ports.clock);

  const sync = liveSession({
    id, ...ports,
    async load() {
      const response = await ports.transport.request(`/api/sessions/${id}/pledges/${pledgeId}/keepsake`);
      return responseData<{ session: SessionPublic; pledge: PledgePublic }>(response);
    },
    loaded({ session, pledge }) {
      state.set({ session, pledge, theme: appearance.resolve(session.default_theme), loading: false, errorMsg: '' });
    },
    failed(error) {
      state.set({ loading: false, errorMsg: error instanceof Error && 'status' in error ? error.message : 'Could not load your keepsake card right now.' });
    },
    status: () => {},
    receive(event) {
      if (event.type === 'session:deleted') {
        sync.invalidate();
        state.set({ pledge: null, session: null, loading: false, errorMsg: 'This Session has been deleted.' });
      } else if (event.type === 'session:updated' || (event.type === 'pledge:deleted' && event.pledgeId === pledgeId) ||
        ('pledge' in event && event.pledge.id === pledgeId && event.type !== 'pledge:spotlight')) {
        void sync.resync();
      }
    },
  });

  return {
    getSnapshot: state.getSnapshot, getServerSnapshot: state.getServerSnapshot, subscribe: state.subscribe,
    start() {
      const stop = sync.start();
      return () => { stop(); state.stop(); };
    },
    actions: {
      changeTheme(theme: ThemeMode) {
        appearance.set(theme);
        state.set({ theme });
      },
      resync: sync.resync,
    },
  };
}
