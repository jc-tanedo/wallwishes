import type { PledgeRecord, SessionAdmin } from '../types';
import { createOrganizerClient, OrganizerRequestError } from '../organizer-client';
import { liveSession, screenState, type ConnectionStatus, type ScreenPorts } from './runtime';

export function createAdminController(id: string, token: string, ports: ScreenPorts) {
  const state = screenState({
    data: null as { session: SessionAdmin; pledges: PledgeRecord[] } | null,
    access: 'active' as 'active' | 'revoked' | 'missing',
    connectionStatus: 'connecting' as ConnectionStatus,
  }, ports.clock);
  const client = createOrganizerClient(id, token, ports.transport.request);
  const sync = liveSession({
    id, ...ports, scope: 'admin',
    load: client.read,
    loaded: (data) => state.set({ data, access: 'active' }),
    failed(error) {
      if (!(error instanceof OrganizerRequestError)) return;
      if (error.status === 401) state.set({ data: null, access: 'revoked' });
      if (error.status === 404) state.set({ data: null, access: 'missing' });
    },
    status: (connectionStatus) => state.set({ connectionStatus }),
    receive(event) {
      if (event.type === 'stream:revoked' || event.type === 'session:deleted') {
        sync.invalidate();
        state.set({ data: null, access: event.type === 'stream:revoked' ? 'revoked' : 'missing' });
      } else if (event.type !== 'pledge:spotlight') void sync.resync();
    },
  });
  return {
    getSnapshot: state.getSnapshot, getServerSnapshot: state.getServerSnapshot, subscribe: state.subscribe,
    start() {
      const stop = sync.start();
      return () => { stop(); state.stop(); };
    },
    actions: { resync: sync.resync },
  };
}
