"""Application configuration loaded from environment variables."""

from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    # MiniMax Hailuo API
    minimax_api_key: str
    minimax_api_base: str = "https://api.minimaxi.com/v1"
    minimax_model: str = "MiniMax-Hailuo-2.3"

    # Webhook callback base URL (must be publicly reachable)
    callback_base_url: str

    # LLM Director Agent (OpenAI-compatible)
    llm_api_key: str
    llm_api_base: str = "https://api.openai.com/v1"
    llm_model: str = "gpt-4o-mini"

    # Database
    database_url: str = "sqlite+aiosqlite:///./hailuo.db"

    # App
    app_env: str = "development"
    enable_mock_videos: bool = False
    allowed_origins: str = "http://localhost:5173"

    @property
    def allowed_origins_list(self) -> list[str]:
        return [o.strip() for o in self.allowed_origins.split(",")]

    @property
    def minimax_callback_url(self) -> str:
        return f"{self.callback_base_url}/api/v1/callback/minimax"

    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"


settings = Settings()
