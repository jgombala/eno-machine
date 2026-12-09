#!/usr/bin/env bash
set -euo pipefail

AWS_REGION="${AWS_REGION:-us-east-1}"

: "${WEB_BUCKET:?set WEB_BUCKET}"
: "${API_BASE:?set API_BASE}"
: "${APP_BASE_URL:?set APP_BASE_URL}"

npm run build -w @eno-machine/oblique-web
API_BASE="${API_BASE}" APP_BASE_URL="${APP_BASE_URL}" \
  node scripts/aws/render-oblique-web-config.mjs packages/oblique-web/dist/config.js

aws s3 sync packages/oblique-web/dist "s3://${WEB_BUCKET}" \
  --delete \
  --cache-control max-age=60 \
  --region "${AWS_REGION}"

if [[ -n "${CLOUDFRONT_DISTRIBUTION_ID:-}" ]]; then
  aws cloudfront create-invalidation \
    --distribution-id "${CLOUDFRONT_DISTRIBUTION_ID}" \
    --paths '/*' >/dev/null
fi

aws s3api get-bucket-location --bucket "${WEB_BUCKET}" --region "${AWS_REGION}" >/dev/null
echo "Published oblique-web to s3://${WEB_BUCKET}"
