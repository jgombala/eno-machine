/**
 * Drift - Pattern Runtime Engine
 * Copyright (C) 2025 Eno Machine Contributors
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import express, { Request, Response } from 'express';
import type { Logger } from 'pino';
import { DriftEngine } from './engine';
import { OSCClient } from './osc-client';
import { Clock } from './clock';
import { ConfigurationSchema } from './schema';
import type { Configuration, Layer, Stack } from './schema';
import { ZodError } from 'zod';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';

export interface ServerConfig {
  port: number;
  cps: number;
}

type RuntimeReadiness = {
  api: 'ready' | 'not_ready';
  superdirt: 'ready' | 'not_ready';
  osc: 'ready' | 'not_ready';
  samples: 'ready' | 'not_ready';
  runtimeMode: 'api_only' | 'full_runtime';
};

/**
 * HTTP API server for Drift
 */
export class DriftServer {
  private app = express();
  private clock: Clock;
  private sampleCacheDir: string;
  private currentConfig: Configuration | null = null;
  private sampleNoteMap: Record<string, number[]> = {};

  constructor(
    private engine: DriftEngine,
    private oscClient: OSCClient,
    private config: ServerConfig,
    private logger: Logger
  ) {
    this.clock = new Clock(config.cps);
    this.engine.setScheduler((cycle) => this.clock.epochSecondsForCycle(cycle));
    this.sampleCacheDir =
      process.env.SAMPLE_CACHE_DIR ??
      path.resolve(process.cwd(), '.sample-cache');
    fs.mkdirSync(this.sampleCacheDir, { recursive: true });
    this.setupRoutes();
  }

  private setupRoutes(): void {
    this.app.use(express.json());

    this.app.get('/ready', async (_req: Request, res: Response) => {
      const readiness = await this.getRuntimeReadiness();
      res.status(readiness.runtimeMode === 'full_runtime' ? 200 : 503).json(readiness);
    });

    // POST /morph - Load new configuration
    this.app.post('/morph', async (req: Request, res: Response) => {
      try {
        const readiness = await this.getRuntimeReadiness();
        if (readiness.runtimeMode !== 'full_runtime') {
          res.status(503).json({
            status: 'error',
            message: 'Drift runtime is not ready to accept morph requests',
            readiness,
          });
          return;
        }

        // Validate request body
        const config = ConfigurationSchema.parse(req.body);

        // Update CPS if specified
        if (config.meta.cps) {
          this.clock.setCps(config.meta.cps);
        }
        if (config.meta.resetCycle) {
          this.clock.reset();
        }

        await this.ensureGmPack(config);

        // Load configuration (hot-swap)
        this.engine.loadConfig(config);
        if (config.meta.resetCycle) {
          this.engine.resetCycleStart();
        }
        this.currentConfig = config;

        this.logger.info(
          { title: config.meta.title, version: config.meta.version },
          'Morph successful'
        );
        res.json({ status: 'success', message: 'Configuration loaded' });
      } catch (error) {
        if (error instanceof ZodError) {
          this.logger.warn({ errors: error.errors }, 'Invalid configuration');
          res.status(400).json({
            status: 'error',
            message: 'Invalid configuration',
            errors: error.errors,
          });
        } else {
          this.logger.error({ error }, 'Morph failed');
          res.status(500).json({
            status: 'error',
            message: (error as Error)?.message ?? 'Internal server error',
          });
        }
      }
    });

    // POST /hush - Stop all patterns
    this.app.post('/hush', async (_req: Request, res: Response) => {
      const cps = this.currentConfig?.meta.cps ?? this.config.cps;
      const config: Configuration = {
        meta: { version: '1.0', title: 'Hush', cps },
        root: { type: 'stack', children: [] },
      };

      try {
        const readiness = await this.getRuntimeReadiness();
        if (readiness.runtimeMode !== 'full_runtime') {
          res.status(503).json({
            status: 'error',
            message: 'Drift runtime is not ready to hush active patterns',
            readiness,
          });
          return;
        }

        this.clock.setCps(cps);
        if (config.meta.resetCycle) {
          this.clock.reset();
        }
        this.engine.loadConfig(config);
        this.currentConfig = config;
        this.oscClient.sendControl('/dirt/hush', []);
        this.logger.info('Hush applied');
        res.json({ status: 'success', message: 'All patterns stopped' });
      } catch (error) {
        this.logger.error({ error }, 'Hush failed');
        res.status(500).json({
          status: 'error',
          message: 'Internal server error',
        });
      }
    });

    // GET /morph - Current configuration
    this.app.get('/morph', (_req: Request, res: Response) => {
      if (!this.currentConfig) {
        res.status(404).json({
          status: 'error',
          message: 'No configuration loaded',
        });
        return;
      }

      res.json({
        status: 'ok',
        config: this.currentConfig,
      });
    });

    // PATCH /morph - Patch current configuration
    this.app.patch('/morph', async (req: Request, res: Response) => {
      if (!this.currentConfig) {
        res.status(400).json({
          status: 'error',
          message: 'No configuration loaded',
        });
        return;
      }

      const body = req.body ?? {};
      const mode = typeof body.mode === 'string' ? body.mode : 'merge';
      if (mode !== 'merge' && mode !== 'append') {
        res.status(400).json({
          status: 'error',
          message: 'Invalid patch mode',
        });
        return;
      }
      const patch = body.config ?? body;

      try {
        let nextConfig: Configuration;

        if (mode === 'append') {
          const appendChildren = this.extractAppendChildren(patch);
          if (appendChildren.length === 0) {
            res.status(400).json({
              status: 'error',
              message: 'append mode requires root.children',
            });
            return;
          }

          const mergedBase = this.deepMerge(
            this.currentConfig,
            this.omitPath(patch, ['root', 'children'])
          );
          nextConfig = this.appendChildren(mergedBase as Configuration, appendChildren);
        } else {
          nextConfig = this.deepMerge(this.currentConfig, patch) as Configuration;
        }

        const validated = ConfigurationSchema.parse(nextConfig);
        if (validated.meta.cps) {
          this.clock.setCps(validated.meta.cps);
        }
        await this.ensureGmPack(validated);
        this.engine.loadConfig(validated);
        this.currentConfig = validated;

        this.logger.info({ mode }, 'Morph patch applied');
        res.json({ status: 'success', mode });
      } catch (error) {
        if (error instanceof ZodError) {
          this.logger.warn({ errors: error.errors }, 'Invalid configuration patch');
          res.status(400).json({
            status: 'error',
            message: 'Invalid configuration patch',
            errors: error.errors,
          });
        } else {
          this.logger.error({ error }, 'Morph patch failed');
          res.status(500).json({
            status: 'error',
            message: (error as Error)?.message ?? 'Internal server error',
          });
        }
      }
    });

    // GET /pulse - Health check
    this.app.get('/pulse', (_req: Request, res: Response) => {
      const clockStats = this.clock.getStats();
      const engineStats = this.engine.getStats();

      res.json({
        status: 'ok',
        uptime: clockStats.uptime,
        currentCycle: clockStats.currentCycle,
        cps: clockStats.cps,
        activePatterns: engineStats.activePatterns,
      });
    });

    // GET /crate/synths - List available SuperDirt synthdefs
    this.app.get('/crate/synths', async (_req: Request, res: Response) => {
      try {
        const reply = await this.oscClient.request('/dirt/synths', [], 1000);
        const synths = reply.slice(1).filter((entry) => typeof entry === 'string');
        this.engine.setSynthDefs(synths as string[]);
        res.json({ status: 'ok', synths });
      } catch (error) {
        this.logger.error({ error }, 'Failed to fetch synths');
        res.status(500).json({ status: 'error', message: 'Failed to fetch synths' });
      }
    });

    // GET /crate/samples - List available sample banks
    this.app.get('/crate/samples', async (_req: Request, res: Response) => {
      try {
        const samples = await this.fetchSampleBanks();
        res.json({ status: 'ok', samples });
      } catch (error) {
        this.logger.error({ error }, 'Failed to fetch samples');
        res.status(500).json({ status: 'error', message: 'Failed to fetch samples' });
      }
    });

    // GET /crate - Check crate sample bank status
    this.app.get('/crate', async (_req: Request, res: Response) => {
      try {
        const samples = await this.fetchSampleBanks();
        const loaded = samples.some((name) => typeof name === 'string' && name.startsWith('crate_'));
        res.json({ status: 'ok', loaded, bankPrefix: 'crate_' });
      } catch (error) {
        this.logger.error({ error }, 'Failed to fetch crate status');
        res.status(500).json({ status: 'error', message: 'Failed to fetch crate status' });
      }
    });

    const handleCrateRequest = async (req: Request, res: Response) => {
      const body = req.body ?? {};
      const repo = typeof body.repo === 'string' ? body.repo.trim() : '';
      const ref = typeof body.ref === 'string' ? body.ref.trim() : '';
      const subdir = typeof body.subdir === 'string' ? body.subdir.trim() : '';
      const rawPaths = Array.isArray(body.paths) ? body.paths : body.path ? [body.path] : [];
      const paths = rawPaths.filter((path: unknown) => typeof path === 'string' && path.length > 0) as string[];
      const bankPrefix = typeof body.bankPrefix === 'string' ? body.bankPrefix : null;

      if (repo) {
        if (bankPrefix === null) {
          res.status(400).json({
            status: 'error',
            message: 'bankPrefix is required when loading a repo',
            hint: 'Provide { "repo": "...", "bankPrefix": "crate_" } (empty string is allowed)',
          });
          return;
        }
        await this.loadSampleRepo(repo, ref, subdir, bankPrefix, res);
        return;
      }

      if (paths.length > 0) {
        if (bankPrefix === null) {
          res.status(400).json({
            status: 'error',
            message: 'bankPrefix is required when loading sample paths',
            hint: 'Provide { "paths": ["..."], "bankPrefix": "crate_" } (empty string is allowed)',
          });
          return;
        }
        await this.loadSamplePaths(paths, bankPrefix, res);
        return;
      }

      res.status(400).json({
        status: 'error',
        message: 'No repo or paths provided',
        hint: 'Provide either { "repo": "...", "bankPrefix": "..." } or { "paths": ["..."], "bankPrefix": "..." }',
      });
    };

    // POST /crate - Load samples (repo or paths) and verify
    this.app.post('/crate', handleCrateRequest);

    // PATCH /crate - Load samples (repo or paths) and verify
    this.app.patch('/crate', handleCrateRequest);
  }

  /**
   * Start the server and clock
   */
  start(): void {
    // Start the clock
    this.clock.start((now, lookahead) => {
      this.engine.tick(now, lookahead);
    });

    // Start HTTP server
    this.app.listen(this.config.port, () => {
      this.logger.info({ port: this.config.port }, 'Drift server started');
    });

    this.refreshSynthDefs(0);
  }

  private cachedApiOnlyReadiness(): RuntimeReadiness {
    return {
      api: 'ready',
      superdirt: 'not_ready',
      osc: 'not_ready',
      samples: 'not_ready',
      runtimeMode: 'api_only',
    };
  }

  private async getRuntimeReadiness(): Promise<RuntimeReadiness> {
    try {
      const synthReply = await this.oscClient.request('/dirt/synths', [], 1000);
      const sampleReply = await this.oscClient.request('/dirt/samples', [], 1000);
      const synths = synthReply.slice(1).filter((entry) => typeof entry === 'string');
      const samples = sampleReply.slice(1).filter((entry) => typeof entry === 'string');

      return {
        api: 'ready',
        superdirt: synths.length > 0 ? 'ready' : 'not_ready',
        osc: 'ready',
        samples: samples.length > 0 ? 'ready' : 'not_ready',
        runtimeMode: synths.length > 0 && samples.length > 0 ? 'full_runtime' : 'api_only',
      };
    } catch (error) {
      this.logger.warn({ error }, 'Runtime readiness probe failed');
      return this.cachedApiOnlyReadiness();
    }
  }

  private async fetchSampleBanks(): Promise<string[]> {
    const reply = await this.oscClient.request('/dirt/samples', [], 2000);
    return reply.slice(1).filter((entry) => typeof entry === 'string') as string[];
  }

  private async waitForSamplePrefix(prefix: string, timeoutMs: number): Promise<boolean> {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      try {
        const samples = await this.fetchSampleBanks();
        if (samples.some((name) => name.startsWith(prefix))) {
          return true;
        }
      } catch {
        // Ignore fetch failures while waiting.
      }
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    return false;
  }

  private inferBankPrefixFromRepo(repo: string): string | null {
    const match = repo.match(/\/([^/]+?)(?:\.git)?$/);
    if (!match) {
      return null;
    }
    const name = match[1];
    if (!name) {
      return null;
    }
    return `${name}_`;
  }

  private async ensureGmPack(config: Configuration): Promise<void> {
    if (!config.gmPack) {
      return;
    }

    const { repo, paths, bankPrefix, ref, subdir } = config.gmPack;

    if (repo) {
      await this.loadSampleRepoInternal(repo, ref ?? '', subdir ?? '', bankPrefix);
      return;
    }

    if (paths) {
      await this.loadSamplePathsInternal(paths, bankPrefix);
      return;
    }

    throw new Error('gmPack must include repo or paths');
  }

  private async loadSamplePathsInternal(
    paths: string[],
    bankPrefix: string | undefined
  ): Promise<{ paths: string[]; bankPrefix?: string }> {
    if (paths.length === 0) {
      throw new Error('No sample paths provided');
    }

    paths.forEach((path) => {
      this.oscClient.sendControl('/dirt/load', [path]);
    });

    if (bankPrefix) {
      const loaded = await this.waitForSamplePrefix(bankPrefix, 10000);
      if (!loaded) {
        this.logger.warn({ paths, bankPrefix }, 'Sample load did not register');
        throw new Error('Sample load did not register');
      }
    }

    this.updateSampleNoteMap(paths, bankPrefix);

    this.logger.info({ paths, bankPrefix }, 'Sample load requested');
    return { paths, bankPrefix };
  }

  private async loadSampleRepoInternal(
    repo: string,
    ref: string,
    subdir: string,
    bankPrefix: string | undefined
  ): Promise<{ repo: string; path: string; bankPrefix?: string; didUpdate: boolean }> {
    const resolvedRepo = this.normalizeRepo(repo);
    if (!resolvedRepo) {
      throw new Error('Unsupported repo format');
    }

    const repoKey = repo.replace(/[^a-zA-Z0-9._-]+/g, '_');
    const repoDir = path.join(this.sampleCacheDir, repoKey);

    this.ensureGitAvailable();
    let didUpdate = false;
    if (!fs.existsSync(repoDir)) {
      this.runGit(['clone', '--depth', '1', resolvedRepo, repoDir], process.cwd());
      didUpdate = true;
    } else {
      const localHead = this.runGit(['-C', repoDir, 'rev-parse', 'HEAD'], process.cwd()).trim();
      if (ref) {
        this.runGit(['-C', repoDir, 'fetch', '--depth', '1', 'origin', ref], process.cwd());
        const remoteHead = this.runGit(['-C', repoDir, 'rev-parse', 'FETCH_HEAD'], process.cwd()).trim();
        if (localHead !== remoteHead) {
          this.runGit(['-C', repoDir, 'checkout', ref], process.cwd());
          didUpdate = true;
        }
      } else {
        this.runGit(['-C', repoDir, 'fetch', '--depth', '1', 'origin'], process.cwd());
        const remoteHead = this.runGit(['-C', repoDir, 'rev-parse', '@{u}'], process.cwd()).trim();
        if (localHead !== remoteHead) {
          this.runGit(['-C', repoDir, 'merge', '--ff-only', '@{u}'], process.cwd());
          didUpdate = true;
        }
      }
    }

    if (ref) {
      this.runGit(['-C', repoDir, 'checkout', ref], process.cwd());
    }

    const resolvedPath = subdir
      ? path.resolve(repoDir, subdir)
      : repoDir;

    if (!resolvedPath.startsWith(repoDir)) {
      throw new Error('Invalid subdir');
    }

    let loaded = false;
    if (bankPrefix) {
      loaded = await this.waitForSamplePrefix(bankPrefix, 1500);
    }

    if (!loaded || didUpdate) {
      this.oscClient.sendControl('/dirt/load', [resolvedPath]);
      if (bankPrefix) {
        const registered = await this.waitForSamplePrefix(bankPrefix, 15000);
        if (!registered) {
          this.logger.warn({ repo: resolvedRepo, path: resolvedPath, bankPrefix }, 'Repo sample load did not register');
          throw new Error('Repo sample load did not register');
        }
      }
    }

    this.updateSampleNoteMap([resolvedPath], bankPrefix);

    this.logger.info({ repo: resolvedRepo, path: resolvedPath, bankPrefix, didUpdate }, 'Repo samples load requested');
    return { repo: resolvedRepo, path: resolvedPath, bankPrefix, didUpdate };
  }

  private updateSampleNoteMap(paths: string[], bankPrefix: string | undefined): void {
    const newMap: Record<string, number[]> = {};

    paths.forEach((rootPath) => {
      if (!fs.existsSync(rootPath)) {
        return;
      }
      const entries = fs.readdirSync(rootPath, { withFileTypes: true });
      entries.forEach((entry) => {
        if (!entry.isDirectory()) {
          return;
        }
        const bankName = bankPrefix ? `${bankPrefix}${entry.name}` : entry.name;
        const bankDir = path.join(rootPath, entry.name);
        let notes: number[] = [];
        try {
          const files = fs.readdirSync(bankDir);
          notes = files
            .map((file) => {
              const match = file.match(/^note_(\d+)\./);
              return match ? Number(match[1]) : null;
            })
            .filter((value): value is number => Number.isFinite(value));
        } catch {
          notes = [];
        }

        if (notes.length > 0) {
          newMap[bankName] = notes.sort((a, b) => a - b);
        }
      });
    });

    if (Object.keys(newMap).length === 0) {
      return;
    }

    this.sampleNoteMap = { ...this.sampleNoteMap, ...newMap };
    this.engine.setSampleNoteMap(this.sampleNoteMap);
  }

  private async loadSamplePaths(
    paths: string[],
    bankPrefix: string | undefined,
    res: Response
  ): Promise<void> {
    if (paths.length === 0) {
      res.status(400).json({ status: 'error', message: 'No sample paths provided' });
      return;
    }

    try {
      const result = await this.loadSamplePathsInternal(paths, bankPrefix);
      res.json({ status: 'success', ...result });
    } catch (error) {
      this.logger.error({ error, paths }, 'Sample load failed');
      res.status(500).json({
        status: 'error',
        message: (error as Error)?.message ?? 'Sample load failed',
      });
    }
  }

  private async loadSampleRepo(
    repo: string,
    ref: string,
    subdir: string,
    bankPrefix: string | undefined,
    res: Response
  ): Promise<void> {
    if (!this.normalizeRepo(repo)) {
      res.status(400).json({ status: 'error', message: 'Unsupported repo format' });
      return;
    }

    try {
      const result = await this.loadSampleRepoInternal(repo, ref, subdir, bankPrefix);
      res.json({ status: 'success', ...result });
    } catch (error: any) {
      this.logger.error({ error, repo }, 'Repo sample load failed');
      res.status(500).json({ status: 'error', message: error?.message ?? 'Repo load failed' });
    }
  }

  private refreshSynthDefs(attempt: number): void {
    const maxAttempts = 5;
    const delayMs = Math.min(500 * (attempt + 1), 3000);

    this.oscClient
      .request('/dirt/synths', [], 1000)
      .then((reply) => {
        const synths = reply.slice(1).filter((entry) => typeof entry === 'string') as string[];
        this.engine.setSynthDefs(synths);
        this.logger.info({ count: synths.length }, 'Synth definitions cached');
      })
      .catch((error) => {
        if (attempt + 1 >= maxAttempts) {
          this.logger.warn({ error }, 'Failed to cache synth definitions');
          return;
        }
        setTimeout(() => this.refreshSynthDefs(attempt + 1), delayMs);
      });
  }

  /**
   * Stop the server and clock
   */
  stop(): void {
    this.clock.stop();
    this.logger.info('Drift server stopped');
  }

  private ensureGitAvailable(): void {
    const result = spawnSync('git', ['--version'], { stdio: 'ignore' });
    if (result.status !== 0) {
      throw new Error('git is required to load sample repos');
    }
  }

  private runGit(args: string[], cwd: string): string {
    const result = spawnSync('git', args, { cwd, encoding: 'utf8' });
    if (result.status !== 0) {
      throw new Error(result.stderr?.toString().trim() || 'git command failed');
    }
    return (result.stdout ?? '').toString();
  }

  private normalizeRepo(repo: string): string | null {
    if (repo.startsWith('github:')) {
      const suffix = repo.slice('github:'.length);
      if (!suffix) return null;
      return `https://github.com/${suffix.replace(/\/+$/, '')}.git`;
    }
    if (repo.startsWith('https://') || repo.startsWith('git@')) {
      return repo;
    }
    return null;
  }

  private deepMerge(target: unknown, source: unknown): unknown {
    if (!this.isPlainObject(target) || !this.isPlainObject(source)) {
      return source ?? target;
    }

    const result: Record<string, unknown> = { ...target };
    Object.entries(source).forEach(([key, value]) => {
      if (this.isPlainObject(value) && this.isPlainObject(result[key])) {
        result[key] = this.deepMerge(result[key], value);
      } else {
        result[key] = value;
      }
    });
    return result;
  }

  private isPlainObject(value: unknown): value is Record<string, unknown> {
    return (
      typeof value === 'object' &&
      value !== null &&
      !Array.isArray(value)
    );
  }

  private appendChildren(
    config: Configuration,
    children: Array<Layer | Stack>
  ): Configuration {
    if (config.root.type === 'stack') {
      return {
        ...config,
        root: {
          ...config.root,
          children: [...config.root.children, ...children],
        },
      };
    }

    return {
      ...config,
      root: {
        type: 'stack',
        children: [config.root, ...children],
      },
    };
  }

  private extractAppendChildren(patch: unknown): Array<Layer | Stack> {
    if (!this.isPlainObject(patch)) {
      return [];
    }
    const root = patch.root;
    if (!this.isPlainObject(root)) {
      return [];
    }
    const children = root.children;
    if (!Array.isArray(children)) {
      return [];
    }
    return children.filter((child) => this.isPlainObject(child)) as Array<Layer | Stack>;
  }

  private omitPath(source: unknown, pathSegments: string[]): unknown {
    if (!this.isPlainObject(source) || pathSegments.length === 0) {
      return source;
    }

    const [head, ...rest] = pathSegments;
    const clone: Record<string, unknown> = { ...source };
    if (!Object.prototype.hasOwnProperty.call(clone, head)) {
      return clone;
    }

    if (rest.length === 0) {
      delete clone[head];
      return clone;
    }

    clone[head] = this.omitPath(clone[head], rest);
    return clone;
  }
}
