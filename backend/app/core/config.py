from pydantic_settings import BaseSettings, SettingsConfigDict
from pydantic import field_validator, model_validator


class Settings(BaseSettings):
    APP_NAME: str = "Soil Analytics System"
    APP_ENV: str = "development"
    DEBUG: bool = True
    PORT: int = 8010
    HOST: str = "127.0.0.1"

    DATABASE_URL: str

    SECRET_KEY: str = "development-only-change-this-secret-key"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 15
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7
    OTP_DELIVERY_PROVIDER: str = ""
    OTP_HASH_SECRET: str = "development-only-change-this-otp-hash-secret"
    OTP_RESEND_COOLDOWN_SECONDS: int = 60
    OTP_MAX_ATTEMPTS: int = 5
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USERNAME: str = ""
    SMTP_PASSWORD: str = ""
    EMAIL_FROM: str = ""
    EMAIL_OTP_PROVIDER: str = "smtp"
    SMS_PROVIDER: str = ""
    SMS_API_KEY: str = ""
    SMS_SENDER_ID: str = ""
    FRONTEND_URL: str = "http://localhost:3000"
    BACKEND_URL: str = "http://127.0.0.1:8010"
    BOOTSTRAP_ADMIN_EMAIL: str = ""
    BOOTSTRAP_ADMIN_PASSWORD: str = ""
    BOOTSTRAP_ADMIN_NAME: str = ""
    SARVAM_API_KEY: str = ""
    SARVAM_TTS_URL: str = "https://api.sarvam.ai/text-to-speech"
    STORAGE_BACKEND: str = "local"
    CLOUD_STORAGE_BUCKET: str = ""

    MAX_UPLOAD_SIZE_MB: int = 10
    ALLOWED_IMAGE_FORMATS: str = "JPEG,PNG"
    CORS_ORIGINS: str = (
        "http://localhost:3000,http://127.0.0.1:3000,"
        "http://localhost:3001,http://127.0.0.1:3001,"
        "http://localhost:8010,http://127.0.0.1:8010"
    )

    @field_validator("DEBUG", mode="before")
    @classmethod
    def parse_debug_flag(cls, value):
        # Some Windows installations export DEBUG=release. Treat that common
        # mode string as false instead of failing settings validation.
        if isinstance(value, str) and value.lower() in {"release", "production"}:
            return False
        return value

    @property
    def cors_origin_list(self) -> list[str]:
        origins = [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]
        # Always guarantee core dev URLs are allowed
        defaults = [
            "http://localhost:3000",
            "http://127.0.0.1:3000",
            "http://localhost:3001",
            "http://127.0.0.1:3001",
        ]
        for d in defaults:
            if d not in origins:
                origins.append(d)
        return origins

    @model_validator(mode="after")
    def validate_auth_configuration(self):
        if self.APP_ENV.lower() == "production":
            if len(self.SECRET_KEY) < 32 or len(self.OTP_HASH_SECRET) < 32:
                raise ValueError("Production requires SECRET_KEY and OTP_HASH_SECRET with at least 32 characters.")
            if self.EMAIL_OTP_PROVIDER != "smtp" or self.SMS_PROVIDER != "2factor":
                raise ValueError("Production requires SMTP email OTP and SMS_PROVIDER=2factor.")
            if not self.SMTP_HOST or not self.EMAIL_FROM or not self.SMS_API_KEY:
                raise ValueError("Production SMTP_HOST, EMAIL_FROM, and SMS_API_KEY are required.")
            if self.SMTP_USERNAME and not self.SMTP_PASSWORD:
                raise ValueError("SMTP_PASSWORD is required when SMTP_USERNAME is set.")
            if self.OTP_DELIVERY_PROVIDER == "console":
                raise ValueError("Console OTP delivery is forbidden in production.")
            if self.JWT_ALGORITHM != "HS256":
                raise ValueError("This service currently supports only HS256 JWT signing.")
        return self

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )


settings = Settings()
