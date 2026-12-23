export const config = {
  issuer: 'https://id.example.com',
  jwksUrl: 'https://id.example.com/.well-known/jwks.json',
  audience: process.env.SERVICE_AUDIENCE ?? '',
};
