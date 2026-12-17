import json
import re

from .base import DeliveryError, Notifier, send_http

TEMPLATE_TOKEN = re.compile(r'\\.|"|\{\{\s*([a-z_]+)\s*\}\}', re.DOTALL)


def render_json_template(template, values):
    in_string = False

    def substitute(match):
        nonlocal in_string
        token = match.group()
        if token == '"':
            in_string = not in_string
        if not match.group(1):
            return token
        key = match.group(1)
        if key not in values:
            raise DeliveryError("JSON 模板含未知变量")
        value = values[key]
        if in_string:
            return json.dumps("" if value is None else str(value), ensure_ascii=False)[1:-1]
        return json.dumps(value, ensure_ascii=False)

    try:
        return json.loads(TEMPLATE_TOKEN.sub(substitute, template))
    except ValueError:
        raise DeliveryError("JSON 模板格式无效") from None


class WebhookNotifier(Notifier):
    async def send(self, client, config, event):
        values = event.model_dump(mode="json")
        template = config.get("json_template")
        body = render_json_template(template, values) if template else values
        await send_http(
            client, config.get("method", "POST"), config["webhook_url"], body, headers=config.get("headers"),
        )
