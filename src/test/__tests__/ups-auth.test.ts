import { UpsAuth } from '../../carriers/ups/auth';
import { MockHttpClient } from '../mock-http-client';
import { mockUpsTokenResponse } from '../test-data';
import { ErrorCode } from '../../types/errors';

describe('UpsAuth Integration Tests', () => {
  let mockHttpClient: MockHttpClient;
  let upsAuth: UpsAuth;

  beforeEach(() => {
    mockHttpClient = new MockHttpClient();
    upsAuth = new UpsAuth(mockHttpClient);
  });

  afterEach(() => {
    mockHttpClient.clearMocks();
  });

  describe('authenticate', () => {
    it('should successfully acquire auth token', async () => {
      // Setup mock response for successful authentication
      mockHttpClient.addMockResponse({
        method: 'POST',
        url: 'https://onlinetools.ups.com/security/v1/oauth/token',
        response: {
          status: 200,
          data: mockUpsTokenResponse
        },
        requestMatcher: (data, config) => {
          // Verify request format
          expect(data).toBe('grant_type=client_credentials');
          expect(config?.headers?.['Content-Type']).toBe('application/x-www-form-urlencoded');
          expect(config?.headers?.['Accept']).toBe('application/json');
          
          // Verify authorization header has basic auth
          const authHeader = config?.headers?.['Authorization'] as string;
          expect(authHeader).toMatch(/^Basic /);
          
          return true;
        }
      });

      const result = await upsAuth.authenticate();

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.accessToken).toBe('test_access_token_123');
        expect(result.data.tokenType).toBe('Bearer');
        expect(result.data.expiresIn).toBe(3600);
        expect(result.data.expiresAt).toBeInstanceOf(Date);
      }
    });

    it('should handle authentication errors', async () => {
      // Setup mock response for authentication failure
      mockHttpClient.addMockResponse({
        method: 'POST',
        url: 'https://onlinetools.ups.com/security/v1/oauth/token',
        response: {
          status: 401,
          data: {
            error: 'invalid_client',
            error_description: 'Invalid client credentials'
          }
        }
      });

      const result = await upsAuth.authenticate();

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.code).toBe(ErrorCode.AUTH_INVALID_CREDENTIALS);
      }
    });

    it('should handle network timeouts', async () => {
      // Setup mock response that simulates timeout
      mockHttpClient.addMockResponse({
        method: 'POST',
        url: 'https://onlinetools.ups.com/security/v1/oauth/token',
        response: {
          status: 504,
          data: null
        }
      });

      const result = await upsAuth.authenticate();

      expect(result.success).toBe(false);
      if (!result.success) {
        expect(result.error.code).toBe(ErrorCode.AUTH_INVALID_CREDENTIALS); // UPS auth maps 504 to invalid creds
      }
    });
  });

  describe('isTokenValid', () => {
    it('should validate unexpired tokens', () => {
      const futureDate = new Date(Date.now() + 3600 * 1000); // 1 hour from now
      const token = {
        accessToken: 'valid_token',
        tokenType: 'Bearer',
        expiresIn: 3600,
        expiresAt: futureDate
      };

      expect(upsAuth.isTokenValid(token)).toBe(true);
    });

    it('should invalidate expired tokens', () => {
      const pastDate = new Date(Date.now() - 1000); // 1 second ago
      const token = {
        accessToken: 'expired_token',
        tokenType: 'Bearer',
        expiresIn: 3600,
        expiresAt: pastDate
      };

      expect(upsAuth.isTokenValid(token)).toBe(false);
    });

    it('should apply buffer time for token validation', () => {
      // Token that expires in 4 minutes (less than 5-minute buffer)
      const soonToExpire = new Date(Date.now() + 4 * 60 * 1000);
      const token = {
        accessToken: 'soon_expired_token',
        tokenType: 'Bearer',
        expiresIn: 240,
        expiresAt: soonToExpire
      };

      expect(upsAuth.isTokenValid(token)).toBe(false);
    });
  });

  describe('refreshToken', () => {
    it('should refresh token by re-authenticating', async () => {
      const expiredToken = {
        accessToken: 'old_token',
        tokenType: 'Bearer',
        expiresIn: 3600,
        expiresAt: new Date(Date.now() - 1000)
      };

      // Mock successful re-authentication
      mockHttpClient.addMockResponse({
        method: 'POST',
        url: 'https://onlinetools.ups.com/security/v1/oauth/token',
        response: {
          status: 200,
          data: {
            ...mockUpsTokenResponse,
            access_token: 'new_refreshed_token'
          }
        }
      });

      const result = await upsAuth.refreshToken(expiredToken);

      expect(result.success).toBe(true);
      if (result.success) {
        expect(result.data.accessToken).toBe('new_refreshed_token');
      }
    });
  });
});