export const otpPolicy = {
  digits: 6,
  expiresInSeconds: 300,
  resendCooldownSeconds: 60,
  maxAttempts: 5,
} as const;
