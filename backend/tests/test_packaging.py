import json
import tomllib
from pathlib import Path

import yaml


ROOT = Path(__file__).resolve().parents[2]
FNOS_PUBLISHED_IMAGE = (
    "shenbourne/live-monitor:1.5.1"
    "@sha256:7c8931c55e048c665a835036e3e29e4bcf1e531a4b5916f9f76b6cfac3e84079"
)


def read_manifest() -> dict[str, str]:
    values = {}
    for line in (ROOT / "packaging/fnos/manifest").read_text(encoding="utf-8").splitlines():
        if "=" in line:
            key, value = line.split("=", 1)
            values[key.strip()] = value.strip()
    return values


def test_fnos_manifest_uses_registered_identity_and_version():
    manifest = read_manifest()
    backend_version = tomllib.loads((ROOT / "backend/pyproject.toml").read_text(encoding="utf-8"))["project"]["version"]
    assert manifest["appname"] == "live-monitor"
    assert manifest["display_name"] == "直播监控"
    assert manifest["desktop_applaunchname"] == "live-monitor.main"
    assert manifest["version"] == backend_version


def test_fnos_desktop_entry_opens_in_app_window():
    entry = json.loads((ROOT / "packaging/fnos/app/ui/config").read_text(encoding="utf-8"))
    launch = entry[".url"]["live-monitor.main"]
    assert launch["title"] == "直播监控"
    assert launch["type"] == "iframe"
    assert launch["protocol"] == "http"
    assert launch["port"] == "8089"
    assert launch["url"] == "/"


def test_fnos_compose_keeps_legacy_volume_and_registered_identity():
    compose = (ROOT / "packaging/fnos/app/docker/docker-compose.yaml").read_text(encoding="utf-8")
    assert "  live-monitor:\n" in compose
    assert "    container_name: live-monitor\n" in compose
    assert "    name: fnos-live-monitor-data\n" in compose
    assert f"    image: {FNOS_PUBLISHED_IMAGE}\n" in compose
    assert "com.shenb.livemonitor" not in compose
    assert "fnos-com-shenb-livemonitor-data" not in compose


def test_fnos_packaging_patch_can_reuse_published_image():
    manifest = read_manifest()
    compose = yaml.safe_load((ROOT / "packaging/fnos/app/docker/docker-compose.yaml").read_text(encoding="utf-8"))
    image = compose["services"]["live-monitor"]["image"]
    assert manifest["version"] == "1.5.1"
    assert image == FNOS_PUBLISHED_IMAGE


def test_fnos_compose_reuses_docker_builtin_bridge_without_creating_networks():
    compose = yaml.safe_load((ROOT / "packaging/fnos/app/docker/docker-compose.yaml").read_text(encoding="utf-8"))
    service = compose["services"]["live-monitor"]
    assert service["network_mode"] == "bridge"
    assert "networks" not in service
    assert "networks" not in compose
    assert set(compose) == {"services", "volumes"}
    assert service["ports"] == ["${TRIM_SERVICE_PORT:-8089}:8080"]
    assert service["volumes"] == ["live-monitor-data:/data"]
    assert service["environment"] == {"APP_ACCESS_PASSWORD": "${wizard_access_password:-}"}
    assert service["restart"] == "unless-stopped"
    assert compose["volumes"]["live-monitor-data"]["name"] == "fnos-live-monitor-data"


def test_fnpack_build_scripts_default_to_signed_identity():
    powershell_script = (ROOT / "scripts/build-fpk.ps1").read_text(encoding="utf-8")
    shell_script = (ROOT / "scripts/build-fpk.sh").read_text(encoding="utf-8")
    assert "NoSign" not in powershell_script
    assert "--nosign" not in powershell_script
    assert "live-monitor'" in powershell_script
    assert "$stage/live-monitor" in shell_script
    assert "com.shenb.livemonitor" not in shell_script
