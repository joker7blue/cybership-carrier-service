import { RateService, Result, AuthToken } from '../interfaces';
import { RateRequest, RateResponse, RateRequestSchema } from '../../types/index';
import { HttpClient } from '../../utils/http-client';
import { UpsRateMapper } from './mapper';
import { UpsRateResponse, UpsErrorResponse } from './types';
import { CarrierIntegrationError, ErrorCode } from '../../types/errors';
import { config } from '../../config/index';

export class UpsRateService implements RateService {
  public readonly carrierId = 'ups';
  public readonly operationType = 'RATING';

  private readonly httpClient: HttpClient;
  private readonly baseUrl: string;

  constructor(httpClient: HttpClient) {
    this.httpClient = httpClient;
    this.baseUrl = config.ups.apiBaseUrl;
  }

  async getRates(request: RateRequest, authToken?: AuthToken): Promise<Result<RateResponse>> {
    try {
      // Validate the request using our schema
      const validationResult = RateRequestSchema.safeParse(request);
      if (!validationResult.success) {
        return {
          success: false,
          error: {
            code: ErrorCode.INVALID_REQUEST,
            message: 'Invalid rate request',
            details: validationResult.error.errors.map(err => ({
              field: err.path.join('.'),
              value: 'input' in err ? err.input : undefined,
              constraint: err.message
            })),
            timestamp: new Date().toISOString(),
            retryable: false
          }
        };
      }

      // Generate request ID for tracking
      const requestId = this.generateRequestId();

      // Map domain request to UPS API format
      const upsRequest = UpsRateMapper.mapToUpsRequest(request, requestId);

      // Prepare headers
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      };

      if (authToken) {
        headers.Authorization = `${authToken.tokenType} ${authToken.accessToken}`;
      }

      // Make API call to UPS
      const response = await this.httpClient.post<UpsRateResponse>(
        '/rating/v1/Rate',
        upsRequest,
        { headers }
      );

      // Map UPS response to our domain format
      const rateResponse = UpsRateMapper.mapFromUpsResponse(response, request);

      return {
        success: true,
        data: rateResponse
      };

    } catch (error) {
      const serviceError = this.handleRateError(error);
      return {
        success: false,
        error: serviceError.toServiceError()
      };
    }
  }

  private handleRateError(error: unknown): CarrierIntegrationError {
    if (error instanceof CarrierIntegrationError) {
      return error;
    }

    // Handle UPS-specific errors
    if (this.isUpsErrorResponse(error)) {
      const upsError = error as UpsErrorResponse;
      const firstError = upsError.response.errors[0];
      
      if (firstError?.code === 'INVALID_REQUEST') {
        return new CarrierIntegrationError({
          code: ErrorCode.INVALID_REQUEST,
          message: firstError.message || 'Invalid request format',
          retryable: false
        });
      }

      return new CarrierIntegrationError({
        code: ErrorCode.CARRIER_API_ERROR,
        message: firstError?.message || 'UPS API error',
        cause: error,
        retryable: false
      });
    }

    return CarrierIntegrationError.fromError(
      error,
      ErrorCode.CARRIER_API_ERROR,
      'UPS rate service error'
    );
  }

  private isUpsErrorResponse(error: unknown): error is UpsErrorResponse {
    return (
      typeof error === 'object' &&
      error !== null &&
      'response' in error &&
      typeof (error as any).response === 'object' &&
      'errors' in (error as any).response &&
      Array.isArray((error as any).response.errors)
    );
  }

  private generateRequestId(): string {
    return `ups_rate_${Date.now()}_${Math.random().toString(36).substr(2, 8)}`;
  }
}