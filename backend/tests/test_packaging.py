import json
import tomllib
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]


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
    manifest = read_manifest()
    compose = (ROOT / "packaging/fnos/app/docker/docker-compose.yaml").read_text(encoding="utf-8")
    assert "  live-monitor:\n" in compose
    assert "    container_name: live-monitor\n" in compose
    assert "    name: fnos-live-monitor-data\n" in compose
    assert f"image: shenbourne/live-monitor:{manifest['version']}" in compose
    assert "com.shenb.livemonitor" not in compose
    assert "fnos-com-shenb-livemonitor-data" not in compose


def test_fnpack_build_scripts_default_to_signed_identity():
    powershell_script = (ROOT / "scripts/build-fpk.ps1").read_text(encoding="utf-8")
    shell_script = (ROOT / "scripts/build-fpk.sh").read_text(encoding="utf-8")
    assert "NoSign" not in powershell_script
    assert "--nosign" not in powershell_script
    assert "live-monitor'" in powershell_script
    assert "$stage/live-monitor" in shell_script
    assert "com.shenb.livemonitor" not in shell_script
