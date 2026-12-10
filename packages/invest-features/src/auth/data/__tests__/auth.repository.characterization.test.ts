import {
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';

const apiGetMock = vi.hoisted(() => vi.fn());

vi.mock('@global-torque/invest-runtime/application-context', () => ({
  useInvestApplicationContext: () => ({
    createApiClient: () => ({
      get: apiGetMock,
    }),
  }),
}));

import { APIError } from '@global-torque/invest-data/service/handlers/apiError';
import { useRepositoryAuth } from '../auth.repository.ts';

describe('IDS-DEFECT-003 auth logout response contract', () => {
  beforeEach(() => {
    apiGetMock.mockReset();
  });

  it('preserves the complete logout response envelope until consumer migration', async () => {
    const response = {
      data: { logout: true },
      status: 200,
      headers: new Headers({ 'x-request-id': 'logout-fixture' }),
    };
    apiGetMock.mockResolvedValue(response);
    const repository = useRepositoryAuth();

    await expect(repository.getLogout('logout-token')).resolves.toBe(response);

    expect(apiGetMock).toHaveBeenCalledWith('/self-service/logout?token=logout-token');
    expect(repository.getLogoutState.value.data).toMatchObject({
      data: { logout: true },
      status: 200,
    });
    expect(repository.getLogoutState.value.data?.headers.get('x-request-id')).toBe('logout-fixture');
  });
});

describe('auth session read', () => {
  beforeEach(() => {
    apiGetMock.mockReset();
  });

  it('treats a 401 session read as signed out without an error state', async () => {
    apiGetMock.mockRejectedValue(new APIError('Unauthorized', new Response(null, { status: 401 })));
    const repository = useRepositoryAuth();

    await expect(repository.getSession()).resolves.toBeNull();

    expect(repository.getSessionState.value).toMatchObject({
      data: undefined,
      error: null,
      loading: false,
    });
  });

  it('ignores a session response that arrives after reset', async () => {
    let resolveSession!: (value: unknown) => void;
    apiGetMock.mockReturnValue(new Promise((resolve) => { resolveSession = resolve; }));
    const repository = useRepositoryAuth();
    const request = repository.getSession();

    repository.resetAll();
    resolveSession({ data: { id: 'previous-user-session' } });
    await request;

    expect(repository.getSessionState.value).toMatchObject({
      data: undefined,
      error: null,
      loading: false,
    });
  });
});
