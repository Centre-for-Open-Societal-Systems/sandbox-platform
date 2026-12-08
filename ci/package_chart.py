"""Package helm/oan-sandbox with this build's images and publish the archive to oan-helm, like oan_a2c_service.

The Jenkins stage "Publish chart" runs this on develop and staging, after the deploy:

    package_chart.py version          prints the chart version: <N.N.N of Chart.yaml>-<branch>.<BUILD_NUMBER>,
                                      e.g. 1.0.0-develop.52 or 1.0.0-staging.7. The images get it as a tag too.
    package_chart.py stage            copies helm/oan-sandbox to built-chart/src/oan-sandbox with the images
                                      API_IMAGE / WEB_IMAGE (repository:tag) and the oan.org annotations;
                                      Jenkins then runs `helm package` on it (helm is a container there)
    package_chart.py develop-charts   staging: prints "<version> <source commit>" of each oan-sandbox chart in
                                      repository/develop/ of oan-helm, newest first. Jenkins picks the one
                                      built from this source tree (oan.org/promoted-from).
    package_chart.py publish          adds the one archive in built-chart/ to repository/<channel>/ of oan-helm
                                      with oan-helm's scripts/ci/publish_chart.py (the publisher a2c, grievance
                                      and DA use). The channel follows from the version.

Unlike the Frappe apps (which load oan-helm's scripts/ci/app_chart.py), sandbox has two images and builds its web
image per environment, so this script is its own. The chart version comes from Chart.yaml: only its N.N.N part is
used, and a published version is never replaced, so bump `version` there for a new release line.

Environment: BRANCH_NAME, BUILD_NUMBER; stage also API_IMAGE, WEB_IMAGE, SOURCE_COMMIT, COMMIT_SUBJECT and, on
staging, PROMOTED_FROM; publish needs GH_TOKEN with push access to oan-helm. DRY_RUN=1 publishes nothing.
Standard library only (it runs in a python container: nothing to install on the agent).

Exit codes: 0 done (or already published by an earlier run of this commit), 1 failure, 3 no credential.
"""

import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CHART = "oan-sandbox"
CHART_DIR = ROOT / "helm" / CHART
OUTPUT = ROOT / "built-chart"
RELEASE = {"develop": "oan-sandbox-1-1794475648", "staging": "oan-sandbox"}
NAMESPACE = "sandbox"
DEPLOY_ENV = {"develop": "dev", "staging": "staging"}
OAN_HELM_SLUG = "Centre-for-Open-Societal-Systems/oan-helm"
RAW = "https://raw.githubusercontent.com/%s/%s/%s"
ALREADY_PUBLISHED = 4


def branch(env):
	name = env["BRANCH_NAME"]
	if name not in RELEASE:
		raise ValueError("only develop and staging publish the chart, not %s" % name)
	return name


def chart_version(env):
	"""<N.N.N>-<develop|staging>.<BUILD_NUMBER>: the form publish_chart.py sends to repository/<branch>/."""
	text = (CHART_DIR / "Chart.yaml").read_text(encoding="utf-8")
	match = re.search(r"(?m)^version:\s*['\"]?(\d+\.\d+\.\d+)", text)
	if not match:
		raise ValueError("no version N.N.N[-...] in %s/Chart.yaml" % CHART_DIR.relative_to(ROOT))
	if not env.get("BUILD_NUMBER", "").isdigit():
		raise ValueError("BUILD_NUMBER is not a number")
	return "%s-%s.%s" % (match.group(1), branch(env), env["BUILD_NUMBER"])


def set_image(text, component, image):
	"""values.yaml with <component>.image.repository and .tag set from `image` (repository:tag), digest cleared."""
	repository, _, tag = image.rpartition(":")
	if not repository or "/" in tag:
		raise ValueError("%s is not repository:tag" % image)
	lines = text.split("\n")
	start = lines.index(component + ":")
	end = next((i for i in range(start + 1, len(lines)) if re.match(r"[^\s#]", lines[i])), len(lines))
	image_line = next(i for i in range(start, end) if lines[i] == "  image:")
	wanted = {"repository": repository, "tag": tag, "digest": ""}
	for i in range(image_line + 1, end):
		found = re.match(r"    (repository|tag|digest):", lines[i])
		if found:
			lines[i] = "    %s: %s" % (found.group(1), json.dumps(wanted.pop(found.group(1))))
		elif not lines[i].startswith("    "):
			break
	if wanted:
		raise ValueError("%s.image has no %s" % (component, ", ".join(sorted(wanted))))
	return "\n".join(lines)


def annotate(text, notes):
	"""Chart.yaml with `notes` set under annotations: (an existing key is replaced)."""
	lines = text.rstrip("\n").split("\n")
	start = lines.index("annotations:")
	end = start + 1
	while end < len(lines) and lines[end].startswith("  "):
		end += 1
	kept = [line for line in lines[start + 1 : end] if line.strip().split(":", 1)[0] not in notes]
	added = ["  %s: %s" % (key, json.dumps(value)) for key, value in notes.items()]
	return "\n".join(lines[: start + 1] + kept + added + lines[end:]) + "\n"


def stage_build(env):
	name = branch(env)
	chart = OUTPUT / "src" / CHART
	shutil.rmtree(str(OUTPUT), ignore_errors=True)
	shutil.copytree(str(CHART_DIR), str(chart))
	values = chart / "values.yaml"
	text = values.read_text(encoding="utf-8")
	text = set_image(text, "api", env["API_IMAGE"])
	text = set_image(text, "web", env["WEB_IMAGE"])
	values.write_text(text, encoding="utf-8")
	notes = {
		"oan.org/source-repository": "Centre-for-Open-Societal-Systems/sandbox-platform",
		"oan.org/source-commit": env["SOURCE_COMMIT"],
		"oan.org/source-subject": env.get("COMMIT_SUBJECT", "")[:200],
		"oan.org/release-name": RELEASE[name],
		"oan.org/release-namespace": NAMESPACE,
		"oan.org/values-overlay": "helm/environments/%s/oan-sandbox.yaml" % DEPLOY_ENV[name],
		"oan.org/chart-source": "https://github.com/Centre-for-Open-Societal-Systems/sandbox-platform/tree/%s/helm/oan-sandbox"
		% name,
	}
	if name == "staging":
		if not env.get("PROMOTED_FROM"):
			raise ValueError("staging needs PROMOTED_FROM, the develop chart of this source tree")
		notes["oan.org/promoted-from"] = env["PROMOTED_FROM"]
	metadata = chart / "Chart.yaml"
	metadata.write_text(annotate(metadata.read_text(encoding="utf-8"), notes), encoding="utf-8")
	print("staged %s %s with %s and %s" % (CHART, chart_version(env), env["API_IMAGE"], env["WEB_IMAGE"]))
	return 0


def main_commit(env):
	"""The newest commit of oan-helm main: a branch URL on raw.githubusercontent.com is cached for minutes."""
	headers = {"Accept": "application/vnd.github.sha"}
	if env.get("GH_TOKEN"):
		headers["Authorization"] = "Bearer " + env["GH_TOKEN"]
	request = urllib.request.Request("https://api.github.com/repos/%s/commits/main" % OAN_HELM_SLUG, headers=headers)
	return urllib.request.urlopen(request, timeout=60).read().decode("ascii").strip()


def develop_charts(env):
	"""(version, source commit) of every oan-sandbox entry of repository/develop/index.yaml, newest first."""
	index = urllib.request.urlopen(
		RAW % (OAN_HELM_SLUG, main_commit(env), "repository/develop/index.yaml"), timeout=60
	).read().decode("utf-8")
	entries, entry, inside = [], None, False
	for line in index.splitlines():
		if re.match(r"  [^\s-].*:$", line):
			inside = line.strip() == CHART + ":"
			continue
		if not inside:
			continue
		if line.startswith("  - "):
			entry = {}
			entries.append(entry)
		found = re.match(r"(?:      (oan\.org/source-commit)|    (version)): ['\"]?([^'\"\s]+)", line)
		if found and entry is not None:
			entry["commit" if found.group(1) else "version"] = found.group(3)
	entries = [item for item in entries if {"version", "commit"} <= set(item)]
	build = lambda item: int(item["version"].rsplit(".", 1)[-1])  # noqa: E731 - all are N.N.N-develop.<build>
	return sorted(entries, key=build, reverse=True)


def develop_charts_build(env):
	for entry in develop_charts(env):
		print(entry["version"], entry["commit"])
	return 0


def publish_build(env):
	if env.get("DRY_RUN") != "1" and not env.get("GH_TOKEN"):
		print("FAIL: no GitHub credential: the chart was not published.")
		return 3
	archives = sorted(OUTPUT.glob("*.tgz"))
	if len(archives) != 1:
		raise ValueError("expected the one archive of this build in %s" % OUTPUT.relative_to(ROOT))
	work = Path(tempfile.mkdtemp(prefix="sandbox-chart-"))
	try:
		publisher = work / "publish_chart.py"
		publisher.write_bytes(
			urllib.request.urlopen(
				RAW % (OAN_HELM_SLUG, main_commit(env), "scripts/ci/publish_chart.py"), timeout=60
			).read()
		)
		result = subprocess.run([sys.executable, str(publisher), str(archives[0])], env=env)
	finally:
		shutil.rmtree(str(work), ignore_errors=True)
	if result.returncode == ALREADY_PUBLISHED:
		# publish_chart.py returns 4 only when the published archive has this archive's source commit.
		print("%s was published by an earlier run of this commit." % archives[0].name)
		return 0
	return result.returncode


def main(argv=None, env=None):
	argv = sys.argv[1:] if argv is None else argv
	env = dict(os.environ if env is None else env)
	actions = {
		"version": lambda e: print(chart_version(e)) or 0,
		"stage": stage_build,
		"develop-charts": develop_charts_build,
		"publish": publish_build,
	}
	if len(argv) != 1 or argv[0] not in actions:
		print("usage: package_chart.py version|stage|develop-charts|publish")
		return 1
	try:
		return actions[argv[0]](env)
	except (KeyError, ValueError, StopIteration, OSError, subprocess.CalledProcessError) as error:
		print("FAIL: %s: %s" % (error.__class__.__name__, error))
		return 1


if __name__ == "__main__":
	sys.exit(main())
