# AWS Staging Deployment

This repo now has a concrete AWS staging contract:

- `oblique-web`: static bundle deployed to AWS Amplify Hosting
- `oblique-api`: ECS/Fargate service built from `packages/oblique-api/Dockerfile`
- `drift`: ECS/Fargate service built from `packages/drift/Dockerfile`

`drift` runs both SuperDirt and the Drift API inside one container so the OSC path stays local to the task.

## Tooling status

- `aws-mcp`: available in this workspace and verified against account `711387109438`
- `ecs-mcp`: no separate server/tool surface is loaded in this session

ECS work therefore uses either:

- AWS MCP `aws___call_aws`
- local `aws` CLI commands in the scripts below

## Topology

- region: `us-east-1` by default
- cluster: `eno-machine-staging`
- `oblique-api` public service behind an internet-facing ALB at `echo.obliq.so`
- `drift` public service on port `3000`
- `oblique-web` published to AWS Amplify Hosting at `portal.obliq.so`

Current tradeoff:

- `oblique-api` can run with `DRIFT_API_BASE` unset, which keeps the creator demo live even before private ECS service discovery is added
- `drift` is deployed and verified separately as its own staging wedge

## Bootstrap

Run once per account/region:

```bash
scripts/aws/bootstrap-staging.sh
```

That creates or ensures:

- ECR repositories for `oblique-api` and `drift`
- CloudWatch log groups
- ECS cluster
- ECS task execution role
- task security groups
- legacy S3 bucket from the previous static-host flow

The script prints the values you need for later deploy steps.

## Image Platform Rule

ECS/Fargate in this staging setup expects `linux/amd64` images.

Both ECS deploy scripts therefore publish with:

```bash
docker buildx build --platform linux/amd64 --provenance=false --push ...
```

Do not switch those scripts back to plain `docker build` on Apple Silicon hosts, or
Fargate may fail with:

```text
CannotPullContainerError: image Manifest does not contain descriptor matching platform 'linux/amd64'
```

## Ensure Oblique API Edge

The browser runtime uses `https://echo.obliq.so`. If the ALB only has an HTTP listener,
the SPA will fail on `POST /auth/demo-login` with `net::ERR_CONNECTION_REFUSED`.

Required environment:

```bash
export AWS_REGION=us-east-1
export ECHO_ALB_ARN=arn:aws:elasticloadbalancing:...
export ECHO_TARGET_GROUP_ARN=arn:aws:elasticloadbalancing:...
export ECHO_CERTIFICATE_ARN=arn:aws:acm:...
```

Optional Route53 repair:

```bash
export HOSTED_ZONE_ID=Z...
export ECHO_HOST=echo.obliq.so
```

Run:

```bash
scripts/aws/ensure-oblique-api-edge.sh
```

That script:

- ensures the ALB security group accepts `80` and `443`
- ensures an HTTPS listener on `443` using the issued ACM certificate
- forces the HTTP listener on `80` to redirect to HTTPS
- optionally upserts the `echo.obliq.so` Route53 alias to the ALB

## Deploy Oblique API

Required environment:

```bash
export AWS_REGION=us-east-1
export CLUSTER_NAME=eno-machine-staging
export OBLIQUE_API_REPOSITORY_URI=...
export ECS_EXECUTION_ROLE_ARN=...
export OBLIQUE_API_SECURITY_GROUP_ID=...
export APP_BASE_URL=https://<web-host>
export DATABASE_URL=libsql://<db-host>
export TURSO_AUTH_TOKEN_ARN=arn:aws:secretsmanager:...
export OBLIQUE_CREATOR_TOKEN_ARN=arn:aws:secretsmanager:...
```

Optional:

```bash
export DRIFT_API_BASE=https://<drift-host>
export ROOM_SCENE_PROVIDER=seeded
```

Deploy:

```bash
scripts/aws/ensure-oblique-api-edge.sh
scripts/aws/deploy-oblique-api-staging.sh
```

## Deploy Drift

Required environment:

```bash
export AWS_REGION=us-east-1
export CLUSTER_NAME=eno-machine-staging
export DRIFT_REPOSITORY_URI=...
export ECS_EXECUTION_ROLE_ARN=...
export DRIFT_SECURITY_GROUP_ID=...
```

Optional:

```bash
export DIRT_SAMPLE_PATHS=/path/inside/container/or-mounted-bundle
export DRIFT_EPHEMERAL_STORAGE_GIB=30
```

Deploy:

```bash
scripts/aws/deploy-drift-staging.sh
```

After deploy, validate:

```bash
curl http://<drift-service>/pulse
curl http://<drift-service>/ready
```

`/ready` is the real gate. Staging is not healthy unless it reports full runtime readiness.

## Deploy Oblique Web

Required environment:

```bash
export AWS_REGION=us-east-1
export API_BASE=https://<api-host>
export APP_BASE_URL=https://<web-host>
export AMPLIFY_APP_NAME=oblique-portal
export AMPLIFY_BRANCH_NAME=production
export AMPLIFY_DOMAIN_NAME=obliq.so
```

Optional:

```bash
export AMPLIFY_CERTIFICATE_ARN=<acm-certificate-arn>
```

Deploy:

```bash
scripts/aws/deploy-oblique-web-amplify.sh
```

The deploy writes `packages/oblique-web/dist/config.js` at publish time so the SPA can point at the hosted API without rebuilding source code for each environment. The script creates a manual-deploy Amplify app and branch if they do not already exist, uploads a zip artifact, and attaches `portal.<domain>` to the production branch.
