/**
 * Drift - Pattern Runtime Engine
 * Copyright (C) 2025 Eno Machine Contributors
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import pino from 'pino';
import { DriftEngine } from './engine';
import { OSCClient } from './osc-client';
import { DriftServer } from './server';

// Configuration from environment variables
const config = {
  server: {
    port: parseInt(process.env.PORT || '3000', 10),
    cps: parseFloat(process.env.CPS || '1.0'),
  },
  osc: {
    host: process.env.OSC_HOST || '127.0.0.1',
    port: parseInt(process.env.OSC_PORT || '57120', 10),
    controlPort: parseInt(process.env.OSC_CONTROL_PORT || '57130', 10),
  },
  log: {
    level: process.env.LOG_LEVEL || 'info',
    pretty: process.env.NODE_ENV !== 'production',
  },
};

// Initialize logger
const logger = pino({
  level: config.log.level,
  transport: config.log.pretty
    ? {
        target: 'pino-pretty',
        options: {
          colorize: true,
          translateTime: 'SYS:standard',
        },
      }
    : undefined,
});

// Initialize components
const oscClient = new OSCClient(config.osc, logger.child({ component: 'osc' }));
const engine = new DriftEngine(oscClient, logger.child({ component: 'engine' }));
const server = new DriftServer(
  engine,
  oscClient,
  config.server,
  logger.child({ component: 'server' })
);

// Graceful shutdown
process.on('SIGTERM', () => {
  logger.info('SIGTERM received, shutting down gracefully');
  server.stop();
  oscClient.close();
  process.exit(0);
});

process.on('SIGINT', () => {
  logger.info('SIGINT received, shutting down gracefully');
  server.stop();
  oscClient.close();
  process.exit(0);
});

// Start the server
logger.info({ config }, 'Starting Drift');
server.start();
