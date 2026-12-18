import hashlib
import hmac
import os
import secrets
from pathlib import Path

from cryptography.fernet import Fernet


class SecretBox:
    def __init__(self, data_dir: Path, env_key: str | None = None):
        data_dir.mkdir(parents=True, exist_ok=True)
        path = data_dir / ".secret_key"
        if env_key:
            key = env_key.encode()
        else:
            if not path.exists():
                temporary = path.with_name(f".key-{secrets.token_hex(8)}")
                try:
                    with os.fdopen(os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "wb") as output:
                        output.write(Fernet.generate_key())
                    try:
                        os.link(temporary, path)
                    except FileExistsError:
                        pass
                finally:
                    temporary.unlink(missing_ok=True)
            key = path.read_bytes().strip()
        self.fernet = Fernet(key)
        self.image_proxy_key = hmac.digest(key, b"live-monitor/image-proxy/v1", "sha256")

    def encrypt(self, plain: str) -> str:
        return self.fernet.encrypt(plain.encode()).decode()

    def decrypt(self, token: str) -> str:
        return self.fernet.decrypt(token.encode()).decode()

    @staticmethod
    def mask(plain: str | None) -> str:
        if not plain:
            return ""
        tail = plain[-4:] if len(plain) > 8 else ""
        return f"已配置 (****{tail})"

    @staticmethod
    def is_masked_or_empty(value: str | None) -> bool:
        return value is None or not value.strip() or value.startswith(("****", "已配置 (****"))


def hash_password(password: str, salt: str | None = None) -> str:
    salt = salt or secrets.token_hex(16)
    digest = hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt), n=2**14, r=8, p=1)
    return f"{salt}:{digest.hex()}"


def verify_password(password: str, stored: str) -> bool:
    return hmac.compare_digest(hash_password(password, stored.split(":")[0]), stored)


def token_digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()
