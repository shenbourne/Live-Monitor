import asyncio
import hmac
import ipaddress
import re
import socket
from time import time
from urllib.parse import urlencode, urlsplit

from fastapi import APIRouter, HTTPException, Request, Response
from httpx import AsyncClient, HTTPError, InvalidURL, URL

from ..auth import SIGNED_IMAGE_ROUTE

router = APIRouter()
IMAGE_LIMIT = 5 * 1024 * 1024
SIGNATURE_AGE = 15 * 60
FETCH_TIMEOUT = 8
MAX_URL_LENGTH = 4096
REFERERS = {
    "hdslb.com": "https://live.bilibili.com/",
    "msstatic.com": "https://www.huya.com/",
    "douyucdn.cn": "https://www.douyu.com/",
    "douyinpic.com": "https://live.douyin.com/",
    "byteimg.com": "https://live.douyin.com/",
}
BROWSER_USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)
IMAGE_ACCEPT = "image/avif,image/webp,image/apng,image/*,*/*;q=0.8"
IMAGE_ACCEPT_LANGUAGE = "zh-CN,zh;q=0.9,en;q=0.8"
DNS_LABEL = re.compile(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?")


def image_target(url):
    if len(url) > MAX_URL_LENGTH or re.search(r"[\x00-\x20\x7f\\]", url):
        raise HTTPException(400, "图片地址格式无效")
    try:
        parts = urlsplit(url)
        host = parts.hostname
    except ValueError:
        raise HTTPException(400, "图片地址格式无效") from None
    if parts.scheme != "https" or not host or parts.netloc.lower() != host or parts.fragment:
        raise HTTPException(400, "图片地址必须使用不含端口或凭据的 HTTPS URL")
    if len(host) <= 253 and all(DNS_LABEL.fullmatch(label) for label in host.split(".")):
        for domain, referer in REFERERS.items():
            if host.endswith(f".{domain}"):
                return host, referer
    raise HTTPException(403, "图片域名不受信任")


def image_signature(box, url, expiry):
    return hmac.digest(box.image_proxy_key, f"{expiry}\n{url}".encode(), "sha256").hex()


def signed_image_url(box, url):
    if not url:
        return None
    try:
        image_target(url)
    except HTTPException:
        return None
    expiry = int(time()) + SIGNATURE_AGE
    query = urlencode({"url": url, "exp": expiry, "sig": image_signature(box, url, expiry)})
    return f"{SIGNED_IMAGE_ROUTE}?{query}"


async def resolve_public_address(host):
    records = await asyncio.get_running_loop().getaddrinfo(host, 443, type=socket.SOCK_STREAM)
    addresses = []
    for *_, socket_address in records:
        address = ipaddress.ip_address(socket_address[0])
        if isinstance(address, ipaddress.IPv6Address) and address.ipv4_mapped:
            address = address.ipv4_mapped
        if (not address.is_global or address.is_multicast or address.is_reserved
                or isinstance(address, ipaddress.IPv6Address) and (address.is_site_local or address.scope_id)):
            raise HTTPException(403, "图片域名解析为受限地址")
        addresses.append(address)
    if not addresses:
        raise HTTPException(502, "图片域名解析失败")
    return str(addresses[0])


async def fetch_image(url, host, referer):
    try:
        async with asyncio.timeout(FETCH_TIMEOUT):
            address = await resolve_public_address(host)
            target = URL(url).copy_with(host=address)
            async with AsyncClient(trust_env=False, follow_redirects=False) as client:
                async with client.stream(
                    "GET", target, headers={
                        "Host": host,
                        "User-Agent": BROWSER_USER_AGENT,
                        "Accept": IMAGE_ACCEPT,
                        "Accept-Language": IMAGE_ACCEPT_LANGUAGE,
                        "Referer": referer,
                        "Accept-Encoding": "identity",
                    },
                    extensions={"sni_hostname": host},
                ) as upstream:
                    if 300 <= upstream.status_code < 400:
                        raise HTTPException(403, "图片上游重定向已拒绝")
                    if upstream.status_code != 200:
                        raise HTTPException(502, "图片上游返回异常状态")
                    content_type = upstream.headers.get("Content-Type", "").partition(";")[0].strip().lower()
                    if not re.fullmatch(r"image/[a-z0-9][a-z0-9.+-]*", content_type):
                        raise HTTPException(415, "上游返回的内容不是图片")
                    if upstream.headers.get("Content-Encoding", "identity").lower() != "identity":
                        raise HTTPException(502, "图片上游返回了不支持的压缩格式")
                    content_length = upstream.headers.get("Content-Length", "")
                    if content_length.isdecimal() and (len(content_length) > 10 or int(content_length) > IMAGE_LIMIT):
                        raise HTTPException(413, "图片超过 5 MB")
                    content = bytearray()
                    async for chunk in upstream.aiter_raw(chunk_size=64 * 1024):
                        if len(content) + len(chunk) > IMAGE_LIMIT:
                            raise HTTPException(413, "图片超过 5 MB")
                        content.extend(chunk)
    except TimeoutError:
        raise HTTPException(504, "获取图片超时") from None
    except (OSError, HTTPError, InvalidURL):
        raise HTTPException(502, "获取上游图片失败") from None
    return Response(bytes(content), media_type=content_type, headers={
        "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "sandbox; default-src 'none'",
    })


@router.get(SIGNED_IMAGE_ROUTE.removeprefix("/api/v1"))
async def proxy_image(request: Request, url: str = "", exp: str = "", sig: str = ""):
    if not re.fullmatch(r"[0-9]{1,12}", exp) or not re.fullmatch(r"[0-9a-f]{64}", sig) or int(exp) <= time():
        raise HTTPException(403, "图片签名无效或已过期")
    host, referer = image_target(url)
    if not hmac.compare_digest(sig, image_signature(request.app.state.secret_box, url, exp)):
        raise HTTPException(403, "图片签名无效或已过期")
    return await fetch_image(url, host, referer)
