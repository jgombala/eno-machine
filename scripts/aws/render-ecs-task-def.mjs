import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const [, , service, outputPath] = process.argv;

if (!service || !outputPath) {
  console.error('usage: node scripts/aws/render-ecs-task-def.mjs <oblique-api|drift> <output-path>');
  process.exit(1);
}

const requireEnv = (name) => {
  const value = process.env[name];
  if (!value) {
    console.error(`missing required environment variable: ${name}`);
    process.exit(1);
  }
  return value;
};

const optionalSecret = (name, valueFrom) => (valueFrom ? [{ name, valueFrom }] : []);

const common = {
  region: requireEnv('AWS_REGION'),
  executionRoleArn: requireEnv('ECS_EXECUTION_ROLE_ARN'),
  taskRoleArn: process.env.ECS_TASK_ROLE_ARN ?? undefined,
  imageTag: process.env.IMAGE_TAG ?? 'latest',
};

const definitions = {
  'oblique-api': () => {
    const repositoryUri = requireEnv('OBLIQUE_API_REPOSITORY_URI');
    const appBaseUrl = requireEnv('APP_BASE_URL');
    const databaseUrl = requireEnv('DATABASE_URL');
    const creatorTokenArn = process.env.OBLIQUE_CREATOR_TOKEN_ARN ?? '';
    const tursoTokenArn = process.env.TURSO_AUTH_TOKEN_ARN ?? '';
    const driftApiBase = process.env.DRIFT_API_BASE ?? '';

    return {
      family: 'oblique-api-staging',
      requiresCompatibilities: ['FARGATE'],
      networkMode: 'awsvpc',
      cpu: '512',
      memory: '1024',
      executionRoleArn: common.executionRoleArn,
      ...(common.taskRoleArn ? { taskRoleArn: common.taskRoleArn } : {}),
      runtimePlatform: {
        operatingSystemFamily: 'LINUX',
        cpuArchitecture: 'X86_64',
      },
      containerDefinitions: [
        {
          name: 'oblique-api',
          image: `${repositoryUri}:${common.imageTag}`,
          essential: true,
          portMappings: [
            {
              containerPort: 3001,
              hostPort: 3001,
              protocol: 'tcp',
              appProtocol: 'http',
              name: 'http',
            },
          ],
          environment: [
            { name: 'PORT', value: '3001' },
            { name: 'DATABASE_URL', value: databaseUrl },
            { name: 'APP_BASE_URL', value: appBaseUrl },
            { name: 'ROOM_SCENE_PROVIDER', value: process.env.ROOM_SCENE_PROVIDER ?? 'seeded' },
            { name: 'OBLIQUE_BODY_LIMIT', value: process.env.OBLIQUE_BODY_LIMIT ?? '16kb' },
            ...(driftApiBase ? [{ name: 'DRIFT_API_BASE', value: driftApiBase }] : []),
          ],
          secrets: [
            ...optionalSecret('TURSO_AUTH_TOKEN', tursoTokenArn),
            ...optionalSecret('OBLIQUE_CREATOR_TOKEN', creatorTokenArn),
          ],
          logConfiguration: {
            logDriver: 'awslogs',
            options: {
              'awslogs-group': '/ecs/eno-machine/oblique-api-staging',
              'awslogs-region': common.region,
              'awslogs-stream-prefix': 'ecs',
            },
          },
          healthCheck: {
            command: [
              'CMD-SHELL',
              "node -e \"fetch('http://127.0.0.1:3001/health').then((res) => process.exit(res.ok ? 0 : 1)).catch(() => process.exit(1))\"",
            ],
            interval: 30,
            timeout: 5,
            retries: 3,
            startPeriod: 20,
          },
        },
      ],
    };
  },
  drift: () => {
    const repositoryUri = requireEnv('DRIFT_REPOSITORY_URI');

    return {
      family: 'drift-staging',
      requiresCompatibilities: ['FARGATE'],
      networkMode: 'awsvpc',
      cpu: '1024',
      memory: '2048',
      ephemeralStorage: {
        sizeInGiB: Number(process.env.DRIFT_EPHEMERAL_STORAGE_GIB ?? '30'),
      },
      executionRoleArn: common.executionRoleArn,
      ...(common.taskRoleArn ? { taskRoleArn: common.taskRoleArn } : {}),
      runtimePlatform: {
        operatingSystemFamily: 'LINUX',
        cpuArchitecture: 'X86_64',
      },
      containerDefinitions: [
        {
          name: 'drift',
          image: `${repositoryUri}:${common.imageTag}`,
          essential: true,
          portMappings: [
            {
              containerPort: 3000,
              hostPort: 3000,
              protocol: 'tcp',
              appProtocol: 'http',
              name: 'http',
            },
          ],
          environment: [
            { name: 'PORT', value: '3000' },
            { name: 'CPS', value: process.env.CPS ?? '1.0' },
            { name: 'OSC_HOST', value: process.env.OSC_HOST ?? '127.0.0.1' },
            { name: 'OSC_PORT', value: process.env.OSC_PORT ?? '57120' },
            { name: 'OSC_CONTROL_PORT', value: process.env.OSC_CONTROL_PORT ?? '57130' },
            { name: 'DIRT_OSC_PORT', value: process.env.DIRT_OSC_PORT ?? '57120' },
            { name: 'DIRT_CONTROL_PORT', value: process.env.DIRT_CONTROL_PORT ?? '57130' },
            { name: 'SAMPLE_CACHE_DIR', value: process.env.SAMPLE_CACHE_DIR ?? '/var/lib/drift/sample-cache' },
            { name: 'LOG_LEVEL', value: process.env.LOG_LEVEL ?? 'info' },
            ...(process.env.DIRT_SAMPLE_PATHS ? [{ name: 'DIRT_SAMPLE_PATHS', value: process.env.DIRT_SAMPLE_PATHS }] : []),
          ],
          logConfiguration: {
            logDriver: 'awslogs',
            options: {
              'awslogs-group': '/ecs/eno-machine/drift-staging',
              'awslogs-region': common.region,
              'awslogs-stream-prefix': 'ecs',
            },
          },
          healthCheck: {
            command: [
              'CMD-SHELL',
              "node -e \"fetch('http://127.0.0.1:3000/ready').then((res) => process.exit(res.ok ? 0 : 1)).catch(() => process.exit(1))\"",
            ],
            interval: 30,
            timeout: 5,
            retries: 5,
            startPeriod: 45,
          },
        },
      ],
    };
  },
};

const render = definitions[service];

if (!render) {
  console.error(`unsupported service: ${service}`);
  process.exit(1);
}

const taskDefinition = render();
mkdirSync(path.dirname(outputPath), { recursive: true });
writeFileSync(outputPath, `${JSON.stringify(taskDefinition, null, 2)}\n`);
