import { HttpClient } from '../utils/http-client';
import { AxiosRequestConfig } from 'axios';
import { CarrierIntegrationError, ErrorCode } from '../types/errors';

export interface MockResponse {
  status: number;
  data: unknown;
  headers?: Record<string, string>;
}

export interface MockRequestPattern {
  method: string;
  url: string;
  response: MockResponse;
  requestMatcher?: (data?: unknown, config?: AxiosRequestConfig) => boolean;
}

export class MockHttpClient implements HttpClient {
  private readonly patterns: MockRequestPattern[] = [];
  private readonly requestLog: Array<{
    method: string;
    url: string;
    data?: unknown;
    config?: AxiosRequestConfig;
    timestamp: Date;
  }> = [];

  addMockResponse(pattern: MockRequestPattern): void {
    this.patterns.push(pattern);
  }

  clearMocks(): void {
    this.patterns.length = 0;
    this.requestLog.length = 0;
  }

  getRequestLog(): typeof this.requestLog {
    return [...this.requestLog];
  }

  async get<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
    return this.makeRequest<T>('GET', url, undefined, config);
  }

  async post<T>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T> {
    return this.makeRequest<T>('POST', url, data, config);
  }

  async put<T>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T> {
    return this.makeRequest<T>('PUT', url, data, config);
  }

  async delete<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
    return this.makeRequest<T>('DELETE', url, undefined, config);
  }

  private async makeRequest<T>(
    method: string,
    url: string,
    data?: unknown,
    config?: AxiosRequestConfig
  ): Promise<T> {
    // Log the request
    const logEntry: any = {
      method,
      url,
      timestamp: new Date()
    };
    
    if (data !== undefined) {
      logEntry.data = data;
    }
    if (config !== undefined) {
      logEntry.config = config;
    }
    
    this.requestLog.push(logEntry);

    // Find matching pattern
    const pattern = this.patterns.find(p => 
      p.method === method && 
      this.urlMatches(p.url, url) &&
      (!p.requestMatcher || p.requestMatcher(data, config))
    );

    if (!pattern) {
      throw new CarrierIntegrationError({
        code: ErrorCode.NETWORK_CONNECTION_FAILED,
        message: `No mock response configured for ${method} ${url}`,
        retryable: false
      });
    }

    // Simulate network delay
    await new Promise(resolve => setTimeout(resolve, 10));

    // Handle error responses
    if (pattern.response.status >= 400) {
      const error = new CarrierIntegrationError({
        code: this.mapStatusToErrorCode(pattern.response.status),
        message: `HTTP ${pattern.response.status}`,
        retryable: pattern.response.status >= 500
      });

      // Attach response data to error for testing
      (error as any).response = {
        status: pattern.response.status,
        data: pattern.response.data,
        headers: pattern.response.headers
      };

      throw error;
    }

    return pattern.response.data as T;
  }

  private urlMatches(pattern: string, actual: string): boolean {
    // Simple pattern matching - exact match or contains
    return actual === pattern || actual.includes(pattern);
  }

  private mapStatusToErrorCode(status: number): ErrorCode {
    switch (status) {
      case 401: return ErrorCode.AUTH_INVALID_CREDENTIALS;
      case 429: return ErrorCode.CARRIER_RATE_LIMIT;
      case 500:
      case 502:
      case 503: return ErrorCode.CARRIER_SERVICE_UNAVAILABLE;
      default: return ErrorCode.CARRIER_API_ERROR;
    }
  }
}