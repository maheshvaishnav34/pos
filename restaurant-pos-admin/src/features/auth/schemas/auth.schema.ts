import { z } from 'zod';

export const STRONG_PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).+$/;

export const strongPasswordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters long.')
  .max(128, 'Password cannot exceed 128 characters.')
  .regex(
    STRONG_PASSWORD_REGEX,
    'Password must contain at least one uppercase letter, one lowercase letter, and one digit.',
  );

export const loginSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(3, 'Enter at least 3 characters for your email or username.')
    .max(255, 'Email or username cannot exceed 255 characters.'),
  password: z
    .string()
    .min(1, 'Enter your password.')
    .max(128, 'Password cannot exceed 128 characters.'),
});

export type LoginFormValues = z.infer<typeof loginSchema>;

export const forgotPasswordSchema = z.object({
  email: z
    .string()
    .trim()
    .min(1, 'Enter your email address.')
    .max(255, 'Email cannot exceed 255 characters.')
    .email('Enter an email address in the format name@restaurant.com.'),
});

export type ForgotPasswordFormValues = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z.object({
  token: z
    .string()
    .trim()
    .min(32, 'Reset token must be at least 32 characters.')
    .max(256, 'Reset token cannot exceed 256 characters.'),
  newPassword: strongPasswordSchema,
});

export type ResetPasswordFormValues = z.infer<typeof resetPasswordSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: z
      .string()
      .min(1, 'Enter your current password.')
      .max(128, 'Password cannot exceed 128 characters.'),
    newPassword: strongPasswordSchema,
  })
  .refine((data) => data.currentPassword !== data.newPassword, {
    path: ['newPassword'],
    message: 'New password must be different from your current password.',
  });

export type ChangePasswordFormValues = z.infer<typeof changePasswordSchema>;
