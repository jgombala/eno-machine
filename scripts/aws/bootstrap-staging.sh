#!/usr/bin/env bash
set -euo pipefail

AWS_REGION="${AWS_REGION:-us-east-1}"
CLUSTER_NAME="${CLUSTER_NAME:-eno-machine-staging}"
OBLIQUE_API_REPOSITORY="${OBLIQUE_API_REPOSITORY:-eno-machine/oblique-api-staging}"
DRIFT_REPOSITORY="${DRIFT_REPOSITORY:-eno-machine/drift-staging}"
WEB_BUCKET_PREFIX="${WEB_BUCKET_PREFIX:-eno-machine-oblique-web-staging}"
EXECUTION_ROLE_NAME="${EXECUTION_ROLE_NAME:-eno-machine-ecs-task-execution}"
OBLIQUE_API_LOG_GROUP="${OBLIQUE_API_LOG_GROUP:-/ecs/eno-machine/oblique-api-staging}"
DRIFT_LOG_GROUP="${DRIFT_LOG_GROUP:-/ecs/eno-machine/drift-staging}"
API_SECURITY_GROUP_NAME="${API_SECURITY_GROUP_NAME:-eno-machine-oblique-api-staging}"
DRIFT_SECURITY_GROUP_NAME="${DRIFT_SECURITY_GROUP_NAME:-eno-machine-drift-staging}"

ACCOUNT_ID="$(aws sts get-caller-identity --query Account --output text --region "${AWS_REGION}")"
VPC_ID="$(aws ec2 describe-vpcs --filters Name=isDefault,Values=true --query 'Vpcs[0].VpcId' --output text --region "${AWS_REGION}")"

if [[ -z "${VPC_ID}" || "${VPC_ID}" == "None" ]]; then
  echo "No default VPC found in ${AWS_REGION}. Set up networking first."
  exit 1
fi

ensure_ecr_repo() {
  local repo_name="$1"
  aws ecr describe-repositories --repository-names "${repo_name}" --region "${AWS_REGION}" >/dev/null 2>&1 || \
    aws ecr create-repository --repository-name "${repo_name}" --region "${AWS_REGION}" >/dev/null
}

ensure_log_group() {
  local name="$1"
  aws logs create-log-group --log-group-name "${name}" --region "${AWS_REGION}" >/dev/null 2>&1 || true
  aws logs put-retention-policy --log-group-name "${name}" --retention-in-days 14 --region "${AWS_REGION}" >/dev/null
}

ensure_security_group() {
  local group_name="$1"
  local port="$2"
  local group_id

  group_id="$(aws ec2 describe-security-groups \
    --filters Name=group-name,Values="${group_name}" Name=vpc-id,Values="${VPC_ID}" \
    --query 'SecurityGroups[0].GroupId' \
    --output text \
    --region "${AWS_REGION}")"

  if [[ -z "${group_id}" || "${group_id}" == "None" ]]; then
    group_id="$(aws ec2 create-security-group \
      --group-name "${group_name}" \
      --description "${group_name}" \
      --vpc-id "${VPC_ID}" \
      --query 'GroupId' \
      --output text \
      --region "${AWS_REGION}")"
  fi

  aws ec2 authorize-security-group-ingress \
    --group-id "${group_id}" \
    --ip-permissions "IpProtocol=tcp,FromPort=${port},ToPort=${port},IpRanges=[{CidrIp=0.0.0.0/0,Description=staging-http}]" \
    --region "${AWS_REGION}" >/dev/null 2>&1 || true

  echo "${group_id}"
}

ensure_execution_role() {
  local trust_doc
  trust_doc="$(mktemp)"
  cat > "${trust_doc}" <<'JSON'
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": {
        "Service": "ecs-tasks.amazonaws.com"
      },
      "Action": "sts:AssumeRole"
    }
  ]
}
JSON

  aws iam get-role --role-name "${EXECUTION_ROLE_NAME}" >/dev/null 2>&1 || \
    aws iam create-role --role-name "${EXECUTION_ROLE_NAME}" --assume-role-policy-document "file://${trust_doc}" >/dev/null

  aws iam attach-role-policy \
    --role-name "${EXECUTION_ROLE_NAME}" \
    --policy-arn arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy >/dev/null

  rm -f "${trust_doc}"
  aws iam get-role --role-name "${EXECUTION_ROLE_NAME}" --query 'Role.Arn' --output text
}

ensure_bucket() {
  local bucket_name="${WEB_BUCKET_PREFIX}-${ACCOUNT_ID}-${AWS_REGION}"

  if ! aws s3api head-bucket --bucket "${bucket_name}" 2>/dev/null; then
    if [[ "${AWS_REGION}" == "us-east-1" ]]; then
      aws s3api create-bucket --bucket "${bucket_name}" --region "${AWS_REGION}" >/dev/null
    else
      aws s3api create-bucket --bucket "${bucket_name}" --region "${AWS_REGION}" \
        --create-bucket-configuration "LocationConstraint=${AWS_REGION}" >/dev/null
    fi
  fi

  echo "${bucket_name}"
}

ensure_ecr_repo "${OBLIQUE_API_REPOSITORY}"
ensure_ecr_repo "${DRIFT_REPOSITORY}"
ensure_log_group "${OBLIQUE_API_LOG_GROUP}"
ensure_log_group "${DRIFT_LOG_GROUP}"
aws ecs create-cluster --cluster-name "${CLUSTER_NAME}" --region "${AWS_REGION}" >/dev/null 2>&1 || true

API_SECURITY_GROUP_ID="$(ensure_security_group "${API_SECURITY_GROUP_NAME}" 3001)"
DRIFT_SECURITY_GROUP_ID="$(ensure_security_group "${DRIFT_SECURITY_GROUP_NAME}" 3000)"
EXECUTION_ROLE_ARN="$(ensure_execution_role)"
WEB_BUCKET="$(ensure_bucket)"

cat <<EOF
AWS_REGION=${AWS_REGION}
AWS_ACCOUNT_ID=${ACCOUNT_ID}
CLUSTER_NAME=${CLUSTER_NAME}
OBLIQUE_API_REPOSITORY_URI=${ACCOUNT_ID}.dkr.ecr.${AWS_REGION}.amazonaws.com/${OBLIQUE_API_REPOSITORY}
DRIFT_REPOSITORY_URI=${ACCOUNT_ID}.dkr.ecr.${AWS_REGION}.amazonaws.com/${DRIFT_REPOSITORY}
ECS_EXECUTION_ROLE_ARN=${EXECUTION_ROLE_ARN}
OBLIQUE_API_SECURITY_GROUP_ID=${API_SECURITY_GROUP_ID}
DRIFT_SECURITY_GROUP_ID=${DRIFT_SECURITY_GROUP_ID}
WEB_BUCKET=${WEB_BUCKET}
EOF
