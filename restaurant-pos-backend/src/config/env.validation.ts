import Joi from 'joi';

export const envValidationSchema = Joi.object<Record<string, unknown>>({
  NODE_ENV: Joi.string().valid('development', 'production', 'test').default('development'),
  PORT: Joi.number().port().default(3000),
  FRONTEND_URL: Joi.string().when('NODE_ENV', {
    is: 'production',
    then: Joi.string().trim().min(1).required(),
    otherwise: Joi.string().trim().default('http://localhost:3001'),
  }),
  DATABASE_URL: Joi.string()
    .pattern(/^postgres(ql)?:\/\//)
    .required()
    .messages({
      'string.pattern.base': 'DATABASE_URL must be a valid PostgreSQL connection URI',
      'any.required': 'DATABASE_URL is required',
    }),
  DB_POOL_MAX: Joi.number().integer().min(1).max(100).default(10),
  DB_IDLE_TIMEOUT_MS: Joi.number().integer().min(1000).default(30000),
  DB_CONNECTION_TIMEOUT_MS: Joi.number().integer().min(500).default(5000),
  REDIS_HOST: Joi.string().trim().default('localhost'),
  REDIS_PORT: Joi.number().port().default(6379),
  REDIS_PASSWORD: Joi.string().allow('').optional().default(''),
  REDIS_DB: Joi.number().integer().min(0).max(15).default(0),
  JWT_SECRET: Joi.string().min(16).required().messages({
    'string.min': 'JWT_SECRET must be at least 16 characters long',
    'any.required': 'JWT_SECRET is required',
  }),
  JWT_REFRESH_SECRET: Joi.string().min(16).optional(),
  JWT_ACCESS_EXPIRES_IN: Joi.string()
    .pattern(/^\d+[smhd]$/i)
    .default('15m'),
  JWT_REFRESH_EXPIRES_IN: Joi.string()
    .pattern(/^\d+[smhd]$/i)
    .default('7d'),
  PASSWORD_RESET_EXPIRES_MINUTES: Joi.number().integer().min(5).max(120).default(15),
  REFRESH_COOKIE_NAME: Joi.string().trim().min(1).default('refresh_token'),
  COOKIE_SECURE: Joi.boolean().truthy('true').falsy('false').optional(),
  THROTTLE_TTL_MS: Joi.number().integer().min(1000).default(60000),
  THROTTLE_LIMIT: Joi.number().integer().min(1).default(100),
  AUTH_THROTTLE_LIMIT: Joi.number().integer().min(1).default(10),
  SWAGGER_ENABLED: Joi.boolean().truthy('true').falsy('false').default(true),
});

export function validateEnv(config: Record<string, unknown>): Record<string, unknown> {
  const result: Joi.ValidationResult<Record<string, unknown>> = envValidationSchema.validate(
    config,
    {
      abortEarly: false,
      allowUnknown: true,
      convert: true,
    },
  );

  if (result.error) {
    throw new Error(`Environment validation error: ${result.error.message}`);
  }

  return result.value;
}
