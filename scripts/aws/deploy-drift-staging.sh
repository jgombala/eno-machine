#!/usr/bin/env bash
set -euo pipefail

AWS_REGION="${AWS_REGION:-us-east-1}"
CLUSTER_NAME="${CLUSTER_NAME:-eno-machine-staging}"
SERVICE_NAME="${SERVICE_NAME:-drift-staging}"
IMAGE_TAG="${IMAGE_TAG:-$(git rev-parse --short HEAD)}"
TASK_DEF_PATH="${TASK_DEF_PATH:-.context/aws/drift-task-definition.json}"

: "${DRIFT_REPOSITORY_URI:?set DRIFT_REPOSITORY_URI}"
: "${ECS_EXECUTION_ROLE_ARN:?set ECS_EXECUTION_ROLE_ARN}"
: "${DRIFT_SECURITY_GROUP_ID:?set DRIFT_SECURITY_GROUP_ID}"

VPC_ID="$(aws ec2 describe-vpcs --filters Name=isDefault,Values=true --query 'Vpcs[0].VpcId' --output text --region "${AWS_REGION}")"
SUBNET_IDS="$(aws ec2 describe-subnets \
  --filters Name=vpc-id,Values="${VPC_ID}" Name=map-public-ip-on-launch,Values=true \
  --query 'Subnets[].SubnetId' \
  --output text \
  --region "${AWS_REGION}")"

if [[ -z "${SUBNET_IDS}" ]]; then
  echo "No public subnets found in default VPC ${VPC_ID}"
  exit 1
fi

aws ecr get-login-password --region "${AWS_REGION}" | \
  docker login --username AWS --password-stdin "${DRIFT_REPOSITORY_URI%/*}"

docker buildx build \
  --platform linux/amd64 \
  --provenance=false \
  -f packages/drift/Dockerfile \
  -t "${DRIFT_REPOSITORY_URI}:${IMAGE_TAG}" \
  --push \
  .

export AWS_REGION ECS_EXECUTION_ROLE_ARN IMAGE_TAG DRIFT_REPOSITORY_URI
export DIRT_SAMPLE_PATHS="${DIRT_SAMPLE_PATHS:-}"
export DIRT_OSC_PORT="${DIRT_OSC_PORT:-57120}"
export DIRT_CONTROL_PORT="${DIRT_CONTROL_PORT:-57130}"
export OSC_HOST="${OSC_HOST:-127.0.0.1}"
export OSC_PORT="${OSC_PORT:-57120}"
export OSC_CONTROL_PORT="${OSC_CONTROL_PORT:-57130}"
export CPS="${CPS:-1.0}"
export LOG_LEVEL="${LOG_LEVEL:-info}"
export SAMPLE_CACHE_DIR="${SAMPLE_CACHE_DIR:-/var/lib/drift/sample-cache}"
export DRIFT_EPHEMERAL_STORAGE_GIB="${DRIFT_EPHEMERAL_STORAGE_GIB:-30}"
export ECS_TASK_ROLE_ARN="${ECS_TASK_ROLE_ARN:-}"

node scripts/aws/render-ecs-task-def.mjs drift "${TASK_DEF_PATH}"

TASK_DEF_ARN="$(aws ecs register-task-definition \
  --cli-input-json "file://${TASK_DEF_PATH}" \
  --query 'taskDefinition.taskDefinitionArn' \
  --output text \
  --region "${AWS_REGION}")"

NETWORK_CONFIGURATION="$(printf 'awsvpcConfiguration={subnets=[%s],securityGroups=[%s],assignPublicIp=ENABLED}' \
  "$(printf '"%s",' ${SUBNET_IDS} | sed 's/,$//')" \
  "${DRIFT_SECURITY_GROUP_ID}")"

if aws ecs describe-services --cluster "${CLUSTER_NAME}" --services "${SERVICE_NAME}" --region "${AWS_REGION}" \
  --query 'services[0].serviceName' --output text >/dev/null 2>&1 && \
  [[ "$(aws ecs describe-services --cluster "${CLUSTER_NAME}" --services "${SERVICE_NAME}" --region "${AWS_REGION}" --query 'services[0].status' --output text)" != "None" ]]; then
  aws ecs update-service \
    --cluster "${CLUSTER_NAME}" \
    --service "${SERVICE_NAME}" \
    --task-definition "${TASK_DEF_ARN}" \
    --force-new-deployment \
    --region "${AWS_REGION}" >/dev/null
else
  aws ecs create-service \
    --cluster "${CLUSTER_NAME}" \
    --service-name "${SERVICE_NAME}" \
    --task-definition "${TASK_DEF_ARN}" \
    --desired-count 1 \
    --launch-type FARGATE \
    --network-configuration "${NETWORK_CONFIGURATION}" \
    --region "${AWS_REGION}" >/dev/null
fi

aws ecs wait services-stable --cluster "${CLUSTER_NAME}" --services "${SERVICE_NAME}" --region "${AWS_REGION}"
aws ecs describe-services \
  --cluster "${CLUSTER_NAME}" \
  --services "${SERVICE_NAME}" \
  --query 'services[0].[serviceName,status,taskDefinition]' \
  --output table \
  --region "${AWS_REGION}"
