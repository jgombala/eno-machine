#!/usr/bin/env bash
set -euo pipefail

AWS_REGION="${AWS_REGION:-us-east-1}"
AMPLIFY_APP_NAME="${AMPLIFY_APP_NAME:-oblique-portal}"
AMPLIFY_BRANCH_NAME="${AMPLIFY_BRANCH_NAME:-production}"
AMPLIFY_DOMAIN_NAME="${AMPLIFY_DOMAIN_NAME:-}"
AMPLIFY_CERTIFICATE_ARN="${AMPLIFY_CERTIFICATE_ARN:-}"
API_BASE="${API_BASE:-}"
APP_BASE_URL="${APP_BASE_URL:-}"

if [[ -z "${API_BASE}" || -z "${APP_BASE_URL}" ]]; then
  echo "API_BASE and APP_BASE_URL are required"
  exit 1
fi

tmp_zip=""
cleanup() {
  if [[ -n "${tmp_zip}" && -f "${tmp_zip}" ]]; then
    rm -f "${tmp_zip}"
  fi
}
trap cleanup EXIT

npm run build -w @eno-machine/oblique-web
API_BASE="${API_BASE}" APP_BASE_URL="${APP_BASE_URL}" \
  node scripts/aws/render-oblique-web-config.mjs packages/oblique-web/dist/config.js

app_id="$(
  aws amplify list-apps \
    --region "${AWS_REGION}" \
    --query "apps[?name=='${AMPLIFY_APP_NAME}'].appId | [0]" \
    --output text
)"

if [[ -z "${app_id}" || "${app_id}" == "None" ]]; then
  custom_rules='[{"source":"/<*>","target":"/index.html","status":"404-200"}]'
  app_id="$(
    aws amplify create-app \
      --name "${AMPLIFY_APP_NAME}" \
      --platform WEB \
      --custom-rules "${custom_rules}" \
      --region "${AWS_REGION}" \
      --query 'app.appId' \
      --output text
  )"
fi

branch_exists="$(
  aws amplify list-branches \
    --app-id "${app_id}" \
    --region "${AWS_REGION}" \
    --query "branches[?branchName=='${AMPLIFY_BRANCH_NAME}'].branchName | [0]" \
    --output text
)"

if [[ -z "${branch_exists}" || "${branch_exists}" == "None" ]]; then
  aws amplify create-branch \
    --app-id "${app_id}" \
    --branch-name "${AMPLIFY_BRANCH_NAME}" \
    --stage PRODUCTION \
    --framework "Vanilla JS" \
    --no-enable-auto-build \
    --region "${AWS_REGION}" >/dev/null
fi

tmp_zip="$(mktemp "/tmp/oblique-web-amplify-XXXXXX")"
rm -f "${tmp_zip}"
tmp_zip="${tmp_zip}.zip"
(
  cd packages/oblique-web/dist
  zip -qr "${tmp_zip}" .
)

job_json="$(
  aws amplify create-deployment \
    --app-id "${app_id}" \
    --branch-name "${AMPLIFY_BRANCH_NAME}" \
    --region "${AWS_REGION}"
)"

job_id="$(printf '%s' "${job_json}" | python3 -c 'import json,sys; print(json.load(sys.stdin)["jobId"])')"
zip_upload_url="$(printf '%s' "${job_json}" | python3 -c 'import json,sys; print(json.load(sys.stdin)["zipUploadUrl"])')"

curl --fail --silent --show-error -T "${tmp_zip}" "${zip_upload_url}" >/dev/null

aws amplify start-deployment \
  --app-id "${app_id}" \
  --branch-name "${AMPLIFY_BRANCH_NAME}" \
  --job-id "${job_id}" \
  --region "${AWS_REGION}" >/dev/null

if [[ -n "${AMPLIFY_DOMAIN_NAME}" ]]; then
  existing_domain="$(
    aws amplify list-domain-associations \
      --app-id "${app_id}" \
      --region "${AWS_REGION}" \
      --query "domainAssociations[?domainName=='${AMPLIFY_DOMAIN_NAME}'].domainName | [0]" \
      --output text
  )"

  if [[ -z "${existing_domain}" || "${existing_domain}" == "None" ]]; then
    if [[ -n "${AMPLIFY_CERTIFICATE_ARN}" ]]; then
      aws amplify create-domain-association \
        --app-id "${app_id}" \
        --domain-name "${AMPLIFY_DOMAIN_NAME}" \
        --sub-domain-settings "prefix=portal,branchName=${AMPLIFY_BRANCH_NAME}" \
        --certificate-settings "type=CUSTOM,customCertificateArn=${AMPLIFY_CERTIFICATE_ARN}" \
        --region "${AWS_REGION}" >/dev/null
    else
      aws amplify create-domain-association \
        --app-id "${app_id}" \
        --domain-name "${AMPLIFY_DOMAIN_NAME}" \
        --sub-domain-settings "prefix=portal,branchName=${AMPLIFY_BRANCH_NAME}" \
        --region "${AWS_REGION}" >/dev/null
    fi
  fi
fi

aws amplify get-app --app-id "${app_id}" --region "${AWS_REGION}" \
  --query 'app.[appId,defaultDomain]' \
  --output table
