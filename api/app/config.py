from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict

_API_DIR = Path(__file__).resolve().parents[1]
_REPO_ROOT = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        # Absolute paths so uvicorn cwd / cached relative loads still find repo .env
        env_file=(str(_API_DIR / ".env"), str(_REPO_ROOT / ".env")),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    database_url: str = (
        "postgresql+psycopg://pm:pm@localhost:5433/pm_ai_workbench"
    )
    api_host: str = "0.0.0.0"
    api_port: int = 8000
    cors_origins: str = "http://localhost:3000"

    pm_ai_gateway_mode: str = "stub"
    pm_ai_gateway_base_url: str = ""
    pm_ai_gateway_api_key: str = ""
    pm_ai_gateway_model: str = ""
    # Think SSE replies are often long PRD drafts; 1024 truncates mid-section.
    pm_ai_chat_max_tokens: int = 4096
    # live 网关调用超时（秒）：长文生成（如 32768 token 的单文件原型）
    # 需要 60~180s，30s 固定超时必然失败（GATEWAY_NETWORK）
    pm_ai_chat_timeout_seconds: int = 240

    pm_ai_embed_dim: int = 1024
    pm_ai_embed_model: str = ""
    pm_ai_embed_path: str = "/v1/embeddings"
    pm_ai_rerank_path: str = "/v1/rerank"
    pm_ai_embed_base_url: str = ""
    pm_ai_embed_api_key: str = ""
    pm_ai_rerank_base_url: str = ""
    pm_ai_rerank_api_key: str = ""

    pm_ai_image_base_url: str = ""
    pm_ai_image_api_key: str = ""
    pm_ai_image_model: str = ""
    pm_ai_image_path: str = "/v1/images/generations"

    pm_gitlab_base_url: str = ""
    pm_gitlab_token: str = ""

    studio_enabled: bool = False
    studio_writes_enabled: bool = False
    studio_od_enabled: bool = False
    studio_docs_enabled: bool = False
    studio_review_enabled: bool = False
    studio_prototype_model: str = ""
    studio_prototype_max_tokens: int = 32768

    # K.1: development defaults to full biz-line visibility
    dev_open_all_biz_lines: bool = True
    auto_seed_biz_lines: bool = True

    # P0 pipeline: skip UI-link / tracking gates on the main path
    skip_ui_link: bool = True
    skip_tracking: bool = True

    def cors_origin_list(self) -> List[str]:
        return [item.strip() for item in self.cors_origins.split(",") if item.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
