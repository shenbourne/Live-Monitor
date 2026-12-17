from ..models import Platform
from .base import InputMode, PlatformRuntimeConfig
from .bilibili import BilibiliAdapter
from .douyin import DouyinAdapter
from .douyu import DouyuAdapter
from .huya import HuyaAdapter


class AdapterRegistry:
    def __init__(self, client=None):
        self.adapters = {
            adapter.platform: adapter(client)
            for adapter in (BilibiliAdapter, HuyaAdapter, DouyuAdapter, DouyinAdapter)
        }

    def get(self, platform):
        return self.adapters[platform]

    def identify(self, raw_input, platform_hint=None, input_mode: InputMode = "auto"):
        if platform_hint is not None:
            return self.get(platform_hint)
        for adapter in self.adapters.values():
            if adapter.can_handle(raw_input):
                return adapter
        if input_mode == "uid":
            return self.get(Platform.BILIBILI)
        if input_mode == "douyin_id":
            return self.get(Platform.DOUYIN)
        raise ValueError("无法识别直播平台，请粘贴支持的链接或先选择平台")

    async def resolve(self, raw_input, platform_hint=None, client=None, config=None, *, input_mode: InputMode = "auto"):
        adapter = self.identify(raw_input, platform_hint, input_mode)
        return await adapter.resolve_target(raw_input, config or PlatformRuntimeConfig(), client, input_mode=input_mode)
