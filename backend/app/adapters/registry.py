from .base import PlatformRuntimeConfig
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

    def identify(self, raw_input, platform_hint=None):
        if platform_hint is not None:
            return self.get(platform_hint)
        for adapter in self.adapters.values():
            if adapter.can_handle(raw_input):
                return adapter
        raise ValueError("无法识别直播平台，请输入支持的直播链接或选择平台后输入房号")

    async def resolve(self, raw_input, platform_hint=None, client=None, config=None):
        adapter = self.identify(raw_input, platform_hint)
        return await adapter.resolve_target(raw_input, config or PlatformRuntimeConfig(), client)
