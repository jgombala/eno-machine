#!/usr/bin/env bash
set -euo pipefail

AWS_REGION="${AWS_REGION:-us-east-1}"

: "${ECHO_ALB_ARN:?set ECHO_ALB_ARN}"
: "${ECHO_TARGET_GROUP_ARN:?set ECHO_TARGET_GROUP_ARN}"
: "${ECHO_CERTIFICATE_ARN:?set ECHO_CERTIFICATE_ARN}"

describe_listener() {
  local port="$1"

  aws elbv2 describe-listeners \
    --load-balancer-arn "${ECHO_ALB_ARN}" \
    --query "Listeners[?Port==\`${port}\`].ListenerArn | [0]" \
    --output text \
    --region "${AWS_REGION}"
}

ensure_https_listener() {
  local listener_arn="$1"

  if [[ -z "${listener_arn}" || "${listener_arn}" == "None" ]]; then
    aws elbv2 create-listener \
      --load-balancer-arn "${ECHO_ALB_ARN}" \
      --protocol HTTPS \
      --port 443 \
      --certificates "CertificateArn=${ECHO_CERTIFICATE_ARN}" \
      --default-actions "Type=forward,TargetGroupArn=${ECHO_TARGET_GROUP_ARN}" \
      --region "${AWS_REGION}" >/dev/null
    return
  fi

  aws elbv2 modify-listener \
    --listener-arn "${listener_arn}" \
    --certificates "CertificateArn=${ECHO_CERTIFICATE_ARN}" \
    --default-actions "Type=forward,TargetGroupArn=${ECHO_TARGET_GROUP_ARN}" \
    --region "${AWS_REGION}" >/dev/null
}

ensure_http_redirect() {
  local listener_arn="$1"
  local redirect_action

  redirect_action="$(mktemp)"
  cat > "${redirect_action}" <<'JSON'
[
  {
    "Type": "redirect",
    "RedirectConfig": {
      "Protocol": "HTTPS",
      "Port": "443",
      "Host": "#{host}",
      "Path": "/#{path}",
      "Query": "#{query}",
      "StatusCode": "HTTP_301"
    }
  }
]
JSON

  if [[ -z "${listener_arn}" || "${listener_arn}" == "None" ]]; then
    aws elbv2 create-listener \
      --load-balancer-arn "${ECHO_ALB_ARN}" \
      --protocol HTTP \
      --port 80 \
      --default-actions "file://${redirect_action}" \
      --region "${AWS_REGION}" >/dev/null
    rm -f "${redirect_action}"
    return
  fi

  aws elbv2 modify-listener \
    --listener-arn "${listener_arn}" \
    --default-actions "file://${redirect_action}" \
    --region "${AWS_REGION}" >/dev/null

  rm -f "${redirect_action}"
}

ensure_alb_ingress() {
  local alb_security_group_id

  alb_security_group_id="$(aws elbv2 describe-load-balancers \
    --load-balancer-arns "${ECHO_ALB_ARN}" \
    --query 'LoadBalancers[0].SecurityGroups[0]' \
    --output text \
    --region "${AWS_REGION}")"

  aws ec2 authorize-security-group-ingress \
    --group-id "${alb_security_group_id}" \
    --ip-permissions \
      "IpProtocol=tcp,FromPort=80,ToPort=80,IpRanges=[{CidrIp=0.0.0.0/0,Description=http}]" \
      "IpProtocol=tcp,FromPort=443,ToPort=443,IpRanges=[{CidrIp=0.0.0.0/0,Description=https}]" \
    --region "${AWS_REGION}" >/dev/null 2>&1 || true
}

ensure_route53_alias() {
  if [[ -z "${HOSTED_ZONE_ID:-}" || -z "${ECHO_HOST:-}" ]]; then
    return
  fi

  local alb_dns
  local alb_zone_id
  local change_batch

  alb_dns="$(aws elbv2 describe-load-balancers \
    --load-balancer-arns "${ECHO_ALB_ARN}" \
    --query 'LoadBalancers[0].DNSName' \
    --output text \
    --region "${AWS_REGION}")"
  alb_zone_id="$(aws elbv2 describe-load-balancers \
    --load-balancer-arns "${ECHO_ALB_ARN}" \
    --query 'LoadBalancers[0].CanonicalHostedZoneId' \
    --output text \
    --region "${AWS_REGION}")"

  change_batch="$(mktemp)"
  cat > "${change_batch}" <<JSON
{
  "Comment": "Upsert ${ECHO_HOST} alias to oblique API ALB",
  "Changes": [
    {
      "Action": "UPSERT",
      "ResourceRecordSet": {
        "Name": "${ECHO_HOST}",
        "Type": "A",
        "AliasTarget": {
          "HostedZoneId": "${alb_zone_id}",
          "DNSName": "${alb_dns}",
          "EvaluateTargetHealth": false
        }
      }
    }
  ]
}
JSON

  aws route53 change-resource-record-sets \
    --hosted-zone-id "${HOSTED_ZONE_ID}" \
    --change-batch "file://${change_batch}" >/dev/null

  rm -f "${change_batch}"
}

ensure_alb_ingress
ensure_https_listener "$(describe_listener 443)"
ensure_http_redirect "$(describe_listener 80)"
ensure_route53_alias

HTTPS_LISTENER_ARN="$(describe_listener 443)"
HTTP_LISTENER_ARN="$(describe_listener 80)"

cat <<EOF
AWS_REGION=${AWS_REGION}
ECHO_ALB_ARN=${ECHO_ALB_ARN}
ECHO_TARGET_GROUP_ARN=${ECHO_TARGET_GROUP_ARN}
ECHO_CERTIFICATE_ARN=${ECHO_CERTIFICATE_ARN}
ECHO_HTTP_LISTENER_ARN=${HTTP_LISTENER_ARN}
ECHO_HTTPS_LISTENER_ARN=${HTTPS_LISTENER_ARN}
EOF
