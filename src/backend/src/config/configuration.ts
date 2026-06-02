export default () => ({
  port: parseInt(process.env.PORT ?? '3001', 10),
  nodeEnv: process.env.NODE_ENV ?? 'development',
  frontendUrl: process.env.FRONTEND_URL ?? 'http://localhost:5173',
  database: {
    url: process.env.DATABASE_URL ?? 'file:./prisma/dev.db',
  },
  devin: {
    apiBaseUrl: process.env.DEVIN_API_BASE_URL ?? 'https://api.devin.ai',
    sourceApiKey: process.env.DEVIN_SOURCE_API_KEY ?? '',
    destinationApiKey: process.env.DEVIN_DESTINATION_API_KEY ?? '',
  },
});
