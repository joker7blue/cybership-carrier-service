import { CarrierAuth, AuthToken, Result } from '../interfaces';
import { HttpClient } from '../../utils/http-client';
import { CarrierIntegrationError, ErrorCode } from '../../types/errors';
import { config } from '../../config/index';

// UPS OAuth API response types
interface UpsTokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  scope?: string;
}

export class UpsAuth implements CarrierAuth {
  private readonly httpClient: HttpClient;
  private readonly clientId: string;
  private readonly clientSecret: string;
  private readonly tokenUrl: string;

  constructor(httpClient: HttpClient) {
    this.httpClient = httpClient;
    this.clientId = config.ups.clientId;
    this.clientSecret = config.ups.clientSecret;
    this.tokenUrl = config.ups.oauthUrl;
  }

  async authenticate(): Promise<Result<AuthToken>> {
    try {
      const credentials = Buffer.from(`${this.clientId}:${this.clientSecret}`).toString('base64');
      
      const response = await this.httpClient.post<UpsTokenResponse>(
        this.tokenUrl,
        'grant_type=client_credentials',
        {
          headers: {
            'Authorization': `Basic ${credentials}`,
            'Content-Type': 'application/x-www-form-urlencoded',
            'Accept': 'application/json'
          }
        }
      );

      const token = this.mapToAuthToken(response);
      return { success: true, data: token };

    } catch (error) {
      const serviceError = this.handleAuthError(error);
      return { success: false, error: serviceError.toServiceError() };
    }
  }

  async refreshToken(token: AuthToken): Promise<Result<AuthToken>> {
    // UPS uses client credentials flow, so refresh is the same as getting a new token
    // In a more complex OAuth flow with refresh tokens, this would be different
    return this.authenticate();
  }

  isTokenValid(token: AuthToken): boolean {
    if (!token || !token.accessToken) {
      return false;
    }

    // Add a 5-minute buffer to account for clock skew and request time
    const bufferMs = 5 * 60 * 1000;
    const now = new Date();
    const expiryWithBuffer = new Date(token.expiresAt.getTime() - bufferMs);

    return now < expiryWithBuffer;
  }

  private mapToAuthToken(response: UpsTokenResponse): AuthToken {
    const expiresAt = new Date(Date.now() + (response.expires_in * 1000));
    
    const token: AuthToken = {
      accessToken: response.access_token,
      tokenType: response.token_type,
      expiresIn: response.expires_in,
      expiresAt
    };
    
    if (response.scope) {
      token.scope = response.scope;
    }
    
    return token;
  }

  private handleAuthError(error: unknown): CarrierIntegrationError {
    if (error instanceof CarrierIntegrationError) {
      // Re-map certain codes for authentication context
      if (error.code === ErrorCode.CARRIER_API_ERROR) {
        return new CarrierIntegrationError({
          code: ErrorCode.AUTH_INVALID_CREDENTIALS,
          message: 'Invalid UPS API credentials',
          cause: error.cause,
          requestId: error.requestId,
          retryable: false
        });
      }
      return error;
    }

    return CarrierIntegrationError.fromError(
      error,
      ErrorCode.AUTH_TOKEN_ACQUISITION_FAILED,
      'UPS authentication failed'
    );
  }
}