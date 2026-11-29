#!/usr/bin/env bash
# Jenkins stage "Publish chart" (develop and staging, after the deploy): publishes helm/oan-sandbox to oan-helm
# repository/<branch>/, the Helm repositories Rancher lists, the way oan_a2c_service, oan_grievance_service and
# oan_da_app_services publish theirs (oan-helm docs/chart-channels.md).
#
#   1. version   <N.N.N of Chart.yaml>-<branch>.<BUILD_NUMBER> (ci/package_chart.py version)
#   2. staging   the develop chart built from this same source tree must be in repository/develop/: staging only
#                publishes what develop published first (oan.org/promoted-from names it)
#   3. images    the API and web images of this build (tag SOURCE_TAG) also get the chart version as a tag, same
#                manifest; a tag that already points at another image fails the stage
#   4. package   the chart with those images (ci/package_chart.py stage, then helm package)
#   5. publish   ci/package_chart.py publish (oan-helm scripts/ci/publish_chart.py; GH_TOKEN = oan-helm-fork-token)
#
# Needs from the Jenkinsfile: BRANCH_NAME, BUILD_NUMBER, ECR_REGISTRY, ECR_REPO_PREFIX, SOURCE_TAG, AWS (aws CLI
# container, with the aws-ecr-creds variables), GH_TOKEN. DRY_RUN=1 tags and publishes nothing.
set -euo pipefail

py() {
  docker run --rm -u "$(id -u):$(id -g)" -e HOME=/tmp \
    -e BRANCH_NAME -e BUILD_NUMBER -e API_IMAGE -e WEB_IMAGE -e SOURCE_COMMIT -e COMMIT_SUBJECT \
    -e PROMOTED_FROM -e GH_TOKEN -e DRY_RUN \
    -v "$PWD:/src" -w /src python:3.12-slim python ci/package_chart.py "$@"
}

CHART_VERSION=$(py version)
SOURCE_COMMIT=$(git rev-parse --verify HEAD)
COMMIT_SUBJECT=$(git log -1 --pretty=%s)
PROMOTED_FROM=
export SOURCE_COMMIT COMMIT_SUBJECT PROMOTED_FROM
echo "Chart oan-sandbox $CHART_VERSION from $SOURCE_COMMIT"

if [ "$BRANCH_NAME" = staging ]; then
  # Versions fetched origin/develop, so the develop commits the index names are in this clone.
  tree=$(git rev-parse "HEAD^{tree}")
  while read -r version commit; do
    [ -n "$commit" ] || continue
    if [ "$(git rev-parse --verify --quiet "$commit^{tree}" || true)" = "$tree" ]; then
      PROMOTED_FROM=$version
      break
    fi
  done < <(py develop-charts)
  if [ -z "$PROMOTED_FROM" ]; then
    echo "No oan-sandbox chart in oan-helm repository/develop/ was built from this source tree: let the develop" >&2
    echo "build of this commit publish its chart, then build staging again. Nothing is published." >&2
    exit 1
  fi
  echo "Promoted from develop chart $PROMOTED_FROM"
fi

# tag <repository>: add CHART_VERSION to the image tagged SOURCE_TAG (never moves a tag set by another build).
tag() {
  local want have manifest media_type
  want=$($AWS ecr describe-images --repository-name "$1" --image-ids imageTag="$SOURCE_TAG" \
    --query 'imageDetails[0].imageDigest' --output text | tr -d '\r')
  have=$($AWS ecr describe-images --repository-name "$1" --image-ids imageTag="$CHART_VERSION" \
    --query 'imageDetails[0].imageDigest' --output text 2>/dev/null | tr -d '\r' || true)
  if [ "$want" = "$have" ]; then return 0; fi
  if [ -n "$have" ] && [ "$have" != None ]; then
    echo "$1:$CHART_VERSION already names another image ($have): bump version in helm/oan-sandbox/Chart.yaml" >&2
    return 1
  fi
  if [ "${DRY_RUN:-}" = 1 ]; then echo "would tag $1:$SOURCE_TAG as $CHART_VERSION"; return 0; fi
  manifest=$($AWS ecr batch-get-image --repository-name "$1" --image-ids imageTag="$SOURCE_TAG" \
    --query 'images[0].imageManifest' --output text)
  media_type=$($AWS ecr batch-get-image --repository-name "$1" --image-ids imageTag="$SOURCE_TAG" \
    --query 'images[0].imageManifestMediaType' --output text | tr -d '\r')
  $AWS ecr put-image --repository-name "$1" --image-tag "$CHART_VERSION" \
    --image-manifest "$manifest" --image-manifest-media-type "$media_type" >/dev/null
  echo "Tagged $1:$SOURCE_TAG as $CHART_VERSION"
}
tag "$ECR_REPO_PREFIX-api"
tag "$ECR_REPO_PREFIX-web"

export API_IMAGE="$ECR_REGISTRY/$ECR_REPO_PREFIX-api:$CHART_VERSION"
export WEB_IMAGE="$ECR_REGISTRY/$ECR_REPO_PREFIX-web:$CHART_VERSION"
py stage
docker run --rm -u "$(id -u):$(id -g)" -e HOME=/tmp -v "$PWD/built-chart:/out" alpine/helm:3.16.3 \
  package /out/src/oan-sandbox --version "$CHART_VERSION" --destination /out
rm -rf built-chart/src
py publish
