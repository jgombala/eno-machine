/**
 * Drift - Pattern Runtime Engine
 * Copyright (C) 2025 Eno Machine Contributors
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

// @ts-expect-error - node-osc types may not be available
import { Client, Server, Message } from 'node-osc';
import type { Logger } from 'pino';

export interface OSCConfig {
  host: string;
  port: number;
  controlPort?: number;
}

/**
 * OSC client for communicating with SuperDirt
 */
export class OSCClient {
  private client: Client;
  private controlClient: Client;
  private messageCount = 0;

  constructor(
    private config: OSCConfig,
    private logger: Logger
  ) {
    this.client = new Client(config.host, config.port);
    this.controlClient = new Client(
      config.host,
      config.controlPort ?? config.port
    );
    this.logger.info({ config }, 'OSC client initialized');
  }

  /**
   * Send a play message to SuperDirt
   * @param params - Parameters for the sound event
   */
  play(params: Record<string, unknown>): void {
    this.send('/dirt/play', this.flattenParams(params), params);
  }

  playAt(params: Record<string, unknown>, epochSeconds: number): void {
    const args = this.flattenParams(params);
    const bundle = {
      timetag: epochSeconds,
      elements: [
        {
          address: '/dirt/play',
          args,
        },
      ],
    };

    this.client.send(bundle, (err: Error | null) => {
      if (err) {
        this.logger.error(
          { err, address: '/dirt/play', args, epochSeconds, context: params },
          'Failed to send OSC bundle'
        );
      }
    });

    this.messageCount++;
  }

  request(address: string, args: Array<string | number | number[]>, timeoutMs = 1000): Promise<any[]> {
    return new Promise((resolve, reject) => {
      const server = new Server(0, this.config.host);
      let settled = false;

      const cleanup = (err?: Error) => {
        if (settled) {
          return;
        }
        settled = true;
        clearTimeout(timer);
        try {
          server.close();
        } catch {
          // Ignore socket close errors during shutdown.
        }
        if (err) {
          reject(err);
        }
      };

      const timer = setTimeout(() => {
        cleanup(new Error(`OSC request timeout for ${address}`));
      }, timeoutMs);

      server.on(address, (msg: any[]) => {
        cleanup();
        resolve(msg);
      });

      server.once('error', (err: Error) => {
        cleanup(err);
      });

      server.once('listening', () => {
        let replyPort: number | undefined;
        try {
          const sock = (server as unknown as { _sock?: { address: () => { port: number } } })._sock;
          replyPort = sock?.address().port;
        } catch (err) {
          cleanup(err instanceof Error ? err : new Error(`OSC reply port unavailable for ${address}`));
          return;
        }

        if (!replyPort) {
          cleanup(new Error(`OSC reply port unavailable for ${address}`));
          return;
        }

        const requestMsg = new Message(address);
        [replyPort, ...args].forEach((arg) => requestMsg.append(arg));
        this.controlClient.send(requestMsg, (err: Error | null) => {
          if (err) {
            cleanup(err);
          }
        });
      });
    });
  }

  send(address: string, args: Array<string | number | number[]>, context?: Record<string, unknown>): void {
    const msg = { address, args };
    this.client.send(msg, (err: Error | null) => {
      if (err) {
        this.logger.error({ err, address, args, context }, 'Failed to send OSC message');
      }
    });

    this.messageCount++;
  }

  sendControl(address: string, args: Array<string | number | number[]>): void {
    const msg = { address, args };
    this.controlClient.send(msg, (err: Error | null) => {
      if (err) {
        this.logger.error({ err, address, args }, 'Failed to send OSC control message');
      }
    });

    this.messageCount++;
  }

  /**
   * Get statistics
   */
  getStats(): { messageCount: number } {
    return { messageCount: this.messageCount };
  }

  /**
   * Close the OSC client
   */
  close(): void {
    this.client.close();
    if (this.controlClient !== this.client) {
      this.controlClient.close();
    }
    this.logger.info('OSC client closed');
  }

  private flattenParams(params: Record<string, unknown>): Array<string | number | number[]> {
    const args: Array<string | number | number[]> = [];
    Object.entries(params).forEach(([key, value]) => {
      args.push(key);
      args.push(value as string | number | number[]);
    });
    return args;
  }
}
