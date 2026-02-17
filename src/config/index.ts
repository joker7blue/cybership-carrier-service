import { z } from 'zod';
import dotenv from 'dotenv';

// Load environment variables
dotenv.config();

// Configuration schema with validation
const ConfigSchema = z.object({
  // Environment
  nodeEnv: z.enum(['development', 'production', 'test']).default('development'),
  logLevel: z.enum(['debug', 'info', 'warn', 'error']).default('info'),

  // UPS API Configuration - required in production
  ups: z.object({
    clientId: z.string().min(1),
    clientSecret: z.string().min(1),
    apiBaseUrl: z.string().url().default('https://onlinetools.ups.com/api'),
    oauthUrl: z.string().url().default('https://onlinetools.ups.com/security/v1/oauth/token')
  }),

  // API Client Configuration
  api: z.object({
    requestTimeout: z.number().int().positive().default(30000),
    maxRetries: z.number().int().nonnegative().default(3),
    rateLimitPerMinute: z.number().int().positive().default(60)
  }),

  // Token Cache Configuration
  cache: z.object({
    redisUrl: z.string().optional(),
    tokenCacheTtl: z.number().int().positive().default(3600), // 1 hour
    useInMemoryCache: z.boolean().default(true)
  })
});

export type Config = z.infer<typeof ConfigSchema>;

function parseConfig(): Config {
  const env = process.env;
  
  try {
    return ConfigSchema.parse({
      nodeEnv: env.NODE_ENV,
      logLevel: env.LOG_LEVEL,
      
      ups: {
        clientId: env.UPS_CLIENT_ID,
        clientSecret: env.UPS_CLIENT_SECRET,
        apiBaseUrl: env.UPS_API_BASE_URL,
        oauthUrl: env.UPS_OAUTH_URL
      },
      
      api: {
        requestTimeout: env.REQUEST_TIMEOUT ? parseInt(env.REQUEST_TIMEOUT, 10) : undefined,
        maxRetries: env.MAX_RETRIES ? parseInt(env.MAX_RETRIES, 10) : undefined,
        rateLimitPerMinute: env.RATE_LIMIT_PER_MINUTE ? parseInt(env.RATE_LIMIT_PER_MINUTE, 10) : undefined
      },
      
      cache: {
        redisUrl: env.REDIS_URL,
        tokenCacheTtl: env.TOKEN_CACHE_TTL ? parseInt(env.TOKEN_CACHE_TTL, 10) : undefined,
        useInMemoryCache: env.REDIS_URL ? false : true
      }
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      const errors = error.errors.map(err => `${err.path.join('.')}: ${err.message}`).join('\n');
      throw new Error(`Configuration validation failed:\n${errors}`);
    }
    throw error;
  }
}

// Validate configuration at startup but allow test environments to have missing values
function validateConfig(): Config {
  try {
    return parseConfig();
  } catch (error) {
    if (process.env.NODE_ENV === 'test') {
      // In test environment, provide defaults for missing required values
      return {
        nodeEnv: 'test',
        logLevel: 'warn',
        ups: {
          clientId: process.env.UPS_CLIENT_ID || 'test_client_id',
          clientSecret: process.env.UPS_CLIENT_SECRET || 'test_client_secret',
          apiBaseUrl: process.env.UPS_API_BASE_URL || 'https://onlinetools.ups.com/api',
          oauthUrl: process.env.UPS_OAUTH_URL || 'https://onlinetools.ups.com/security/v1/oauth/token'
        },
        api: {
          requestTimeout: 5000,
          maxRetries: 1,
          rateLimitPerMinute: 60
        },
        cache: {
          tokenCacheTtl: 3600,
          useInMemoryCache: true
        }
      };
    }
    throw error;
  }
}

// Singleton configuration instance
export const config = validateConfig();

// Helper function to check if we're in a specific environment
export function isProduction(): boolean {
  return config.nodeEnv === 'production';
}

export function isDevelopment(): boolean {
  return config.nodeEnv === 'development';
}

export function isTest(): boolean {
  return config.nodeEnv === 'test';
}