import axios, { AxiosInstance, AxiosRequestConfig, AxiosResponse, AxiosError } from 'axios';
import { Config } from '../config/index';
import { CarrierIntegrationError, ErrorCode } from '../types/errors';

export interface HttpClient {
  get<T>(url: string, config?: AxiosRequestConfig): Promise<T>;
  post<T>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T>;
  put<T>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T>;
  delete<T>(url: string, config?: AxiosRequestConfig): Promise<T>;
}

export class AxiosHttpClient implements HttpClient {
  private readonly client: AxiosInstance;

  constructor(config: Config, baseURL?: string) {
    const axiosConfig: any = {
      timeout: config.api.requestTimeout,
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json'
      }
    };
    
    if (baseURL) {
      axiosConfig.baseURL = baseURL;
    }

    this.client = axios.create(axiosConfig);

    // Request interceptor for logging and request ID
    this.client.interceptors.request.use(
      (config) => {
        // Add request ID for tracing
        config.headers = config.headers || {};
        config.headers['X-Request-ID'] = this.generateRequestId();
        return config;
      },
      (error) => {
        return Promise.reject(this.handleError(error));
      }
    );

    // Response interceptor for error handling
    this.client.interceptors.response.use(
      (response) => response,
      (error) => {
        return Promise.reject(this.handleError(error));
      }
    );
  }

  async get<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
    const response = await this.client.get<T>(url, config);
    return response.data;
  }

  async post<T>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T> {
    const response = await this.client.post<T>(url, data, config);
    return response.data;
  }

  async put<T>(url: string, data?: unknown, config?: AxiosRequestConfig): Promise<T> {
    const response = await this.client.put<T>(url, data, config);
    return response.data;
  }

  async delete<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
    const response = await this.client.delete<T>(url, config);
    return response.data;
  }

  private handleError(error: unknown): CarrierIntegrationError {
    if (axios.isAxiosError(error)) {
      const axiosError = error as AxiosError;
      const requestId = axiosError.config?.headers?.['X-Request-ID'] as string;

      // Handle different HTTP error scenarios
      if (axiosError.code === 'ECONNABORTED' || axiosError.code === 'ETIMEDOUT') {
        return new CarrierIntegrationError({
          code: ErrorCode.NETWORK_TIMEOUT,
          message: `Request timed out after ${axiosError.config?.timeout}ms`,
          cause: axiosError,
          requestId,
          retryable: true
        });
      }

      if (axiosError.response) {
        const status = axiosError.response.status;
        const statusText = axiosError.response.statusText;

        if (status === 429) {
          return new CarrierIntegrationError({
            code: ErrorCode.CARRIER_RATE_LIMIT,
            message: 'Rate limit exceeded',
            cause: axiosError,
            requestId,
            retryable: true
          });
        }

        if (status === 401) {
          return new CarrierIntegrationError({
            code: ErrorCode.AUTH_INVALID_CREDENTIALS,
            message: 'Authentication failed',
            cause: axiosError,
            requestId,
            retryable: false
          });
        }

        if (status >= 500) {
          return new CarrierIntegrationError({
            code: ErrorCode.CARRIER_SERVICE_UNAVAILABLE,
            message: `Service error: ${status} ${statusText}`,
            cause: axiosError,
            requestId,
            retryable: true
          });
        }

        return new CarrierIntegrationError({
          code: ErrorCode.CARRIER_API_ERROR,
          message: `HTTP ${status}: ${statusText}`,
          cause: axiosError,
          requestId,
          retryable: false
        });
      }

      return new CarrierIntegrationError({
        code: ErrorCode.NETWORK_CONNECTION_FAILED,
        message: 'Network connection failed',
        cause: axiosError,
        requestId,
        retryable: true
      });
    }

    return CarrierIntegrationError.fromError(error, ErrorCode.UNKNOWN_ERROR);
  }

  private generateRequestId(): string {
    return `req_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }
}