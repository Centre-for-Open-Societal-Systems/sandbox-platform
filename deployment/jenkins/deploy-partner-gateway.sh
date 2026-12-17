#!/usr/bin/env bash
# Installs or upgrades the oan-partner-gateway release (chart deploy/apisix-partner-gateway/k8s: the partner
# APIs sandbox apps call). staging: on the QA cluster from the deploy agent (label oan-ci-deploy), after the
# oan-sandbox release. develop: on the oan_dev k3s VM, piped over SSH like deploy.sh (GATEWAY_VALUES=
# helm/environments/dev/oan-partner-gateway.yaml; the VM has the chart and values, no git). Like oan_grievance_service's ci/deploy-gateway.sh: the chart only holds ApisixRoute, ApisixUpstream and
# ApisixPluginConfig objects, which the APISIX Ingress Controller of the api6-gateway release picks up from
# any namespace, so it is installed into the sandbox namespace, where the deployer can write.
#
#   KUBECONFIG=... bash deployment/jenkins/deploy-partner-gateway.sh
#
# Optional: GATEWAY_RELEASE, NAMESPACE, GATEWAY_APISIX_NAMESPACE, GATEWAY_CHART, GATEWAY_VALUES.
# Needs helm and kubectl on the agent. The routes are generated from apis.yaml and committed; run
# generate_k8s_chart.py and commit when apis.yaml changes (deploy/apisix-partner-gateway/README.md).
set -euo pipefail
export KUBECONFIG="${KUBECONFIG:-$HOME/.kube/config}"

RELEASE="${GATEWAY_RELEASE:-oan-partner-gateway}"
NS="${NAMESPACE:-sandbox}"
APISIX_NS="${GATEWAY_APISIX_NAMESPACE:-api6-gateway}"
CHART="${GATEWAY_CHART:-deploy/apisix-partner-gateway/k8s}"
VALUES="${GATEWAY_VALUES:-helm/environments/staging/oan-partner-gateway.yaml}"
test -f "$VALUES" || { echo "Values file $VALUES is missing" >&2; exit 1; }

# The generated chart must match apis.yaml (needs python3 with PyYAML; skipped otherwise).
if [ -d .git ] && python3 -c 'import yaml' 2>/dev/null; then
  python3 deploy/apisix-partner-gateway/generate_k8s_chart.py
  git diff --exit-code -- deploy/apisix-partner-gateway \
    || { echo "deploy/apisix-partner-gateway is out of date with apis.yaml: run generate_k8s_chart.py and commit" >&2; exit 1; }
else
  echo "=== not a git checkout or no PyYAML: skipping the generator drift check ==="
fi

# The rate limiter's Redis ships with the APISIX release, whose name carries a suffix that changes on every
# redeploy, so find the Service by its labels.
REDIS_SVC="$(kubectl -n "${APISIX_NS}" get svc \
  -l app.kubernetes.io/name=redis,app.kubernetes.io/component=master -o jsonpath='{.items[*].metadata.name}')"
case "${REDIS_SVC}" in
  ''|*' '*) echo "expected exactly one Redis master Service in ${APISIX_NS}, found: '${REDIS_SVC}'" >&2; exit 1 ;;
esac
REDIS_HOST="${REDIS_SVC}.${APISIX_NS}.svc.cluster.local"

echo "=== Partner gateway ${RELEASE}: namespace ${NS}, APISIX in ${APISIX_NS} ==="
helm lint "${CHART}" -f "${VALUES}" --set redis.host="${REDIS_HOST}"

if ! helm upgrade --install "${RELEASE}" "${CHART}" --namespace "${NS}" -f "${VALUES}" \
  --set redis.host="${REDIS_HOST}" --wait --timeout 5m; then
  echo "=== helm upgrade failed ===" >&2
  helm -n "${NS}" history "${RELEASE}" --max 3 || true
  exit 1
fi

helm -n "${NS}" status "${RELEASE}"
kubectl -n "${NS}" get apisixroute,apisixupstream,apisixpluginconfig -l app=oan-partner-gateway
echo "=== partner gateway deploy complete: ${RELEASE} ==="
